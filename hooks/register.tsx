import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register } from 'claude-code'

import type { Activity, Crew, Loop, Member, PlanItem } from '../types'
import { clawd, say } from './clawd'
import type { Icon, Pose } from './clawd'
import { RAINBOW, rainbowWord } from './rainbow'
import { LAT, LON, phaseAt, weatherOf } from './sky'
import type { Sky } from './sky'

const PANE = 'equipe'
// Desks a row by the panel's width, in cells: 1 below TWO_FROM, 2 below THREE_FROM, 3 from there on (never more).
const TWO_FROM = 38
const THREE_FROM = 60
const TITLE = "Travail d'équipe"
const MAX = 30
// Subagents started within this time of each other are one batch, which leaves the desks together.
const BATCH_MS = 15_000

const THINK: Activity = { verb: 'Réfléchit' }
const IDLE: Activity = { verb: 'Au repos' }

const EMPTY: Crew = { lead: { isWorking: false, activity: IDLE, actions: 0, context: 0 }, members: [] }
// Change the tag when Crew's fields change: it declines what an earlier version stored.
const crew = atom({ plugin: 'equipe-agents', key: 'crew' } as const, EMPTY, { shape: 'crew-2' })

// Tools still running per loop ('main' or an agent id), so parallel calls end in "Réfléchit" only once all are back.
const pending = new Map<string, number>()

// The usage bar's button that opens this panel.
const BAR = { plugin: 'barre-usage', element: 'equipe' }
// Prompts given at spawn, by their short description: the agent's id is not known yet then.
const briefs = new Map<string, string>()

// What a Workflow call stores once launched: the workflow's name and the folder of its journal.
type Run = { workflowName?: string; runId?: string; transcriptDir?: string }
// Each run, read once from the transcript by the Workflow call that started it.
const runs = new Map<string, Promise<Run>>()
// Workflow agents whose journal line is not read yet, with their run: the run writes it just after they start.
const unplaced = new Map<string, string>()

// A run not recorded yet is asked again at its next agent.
const runOf = ($: EngineInterface, run: string, call: string) => {
  const known = runs.get(run)
  if (known) return known
  const found = $.session.messages().then(
    rows => {
      const uses = rows.flatMap(r => r.toolUses).filter(u => u.tool === 'Workflow')
      const use = uses.find(u => u.tool_use_id === call) ?? uses.find(u => (u.result as Run | undefined)?.runId === run)
      const record = (use?.result ?? {}) as Run
      if (!record.transcriptDir) runs.delete(run)
      return record
    },
    (): Run => {
      runs.delete(run)
      return {}
    },
  )
  runs.set(run, found)
  return found
}

// The agents a run started, from its journal: one line each, with its label and its phase.
type Started = { type: string; agentId: string; label?: string; phase?: string }
const startedIn = async ($: EngineInterface, dir: string) =>
  (await $.fs.read(`${dir}/journal.jsonl`).catch(() => '')).split('\n').flatMap(line => {
    try {
      const j = JSON.parse(line) as Partial<Started>
      return j.type === 'started' && j.agentId ? [j as Started] : []
    } catch {
      // The last line, still being written.
      return []
    }
  })

// The workflow's name on each of its agents, and the phase each one is in, from the run's journal.
const place = async ($: EngineInterface, run: string) => {
  const record = await runs.get(run)
  if (!record?.transcriptDir) return
  const phases = new Map<string, string>()
  for (const j of await startedIn($, record.transcriptDir)) {
    unplaced.delete(j.agentId)
    if (j.phase) phases.set(j.agentId, j.phase)
  }
  const name = record.workflowName
  await update($, crew, c => ({
    ...c,
    members: c.members.map(m => {
      const phase = phases.get(m.id) ?? m.flow?.phase
      return m.flow?.run === run ? { ...m, flow: { ...m.flow, ...(name ? { name } : {}), ...(phase ? { phase } : {}) } } : m
    }),
  }))
}

// A workflow agent whose phase is not read yet looks again, at each model call and at its end.
const seek = ($: EngineInterface, agentId?: string) => {
  const run = agentId === undefined ? undefined : unplaced.get(agentId)
  if (run !== undefined) void place($, run)
}

// The session's workflow runs, read once from its Workflow calls: a run launched later has its agents joined at their spawn.
type Launched = Run & { runId: string; transcriptDir: string }
let launched: Promise<Launched[]> | undefined
// Agents already looked for, each one once.
const sought = new Set<string>()
// The calls an agent's record holds, of the tools tracked below, each by its id: the requests it sent repeat the earlier ones.
const COUNTED = /"type":"tool_use","id":"([^"]+)","name":"(?:Read|Grep|Glob|Edit|Write|NotebookEdit|Bash|PowerShell|WebFetch|WebSearch)"/g

// A workflow agent at work before the mod loaded was never heard at its spawn: found in its run's journal at its first call, it joins then.
// Only an agent that acts joins: an unfinished line of a run that died with an earlier session stays out.
const adopt = async ($: EngineInterface, id?: string) => {
  if (id === undefined || sought.has(id)) return
  sought.add(id)
  if ((await read($, crew)).members.some(m => m.id === id)) return
  launched ??= $.session.messages().then(
    rows =>
      rows
        .flatMap(r => r.toolUses)
        .filter(u => u.tool === 'Workflow')
        .map(u => (u.result ?? {}) as Run)
        .filter((r): r is Launched => !!r.runId && !!r.transcriptDir)
        .reverse(),
    () => [],
  )
  for (const record of await launched) {
    const dir = record.transcriptDir
    const j = (await startedIn($, dir)).find(s => s.agentId === id)
    if (!j) continue
    // Its start and its actions so far, from its own records.
    // shortcut: a record over 4 MiB is refused by $.fs.read and its count starts at 0, fine while agents stay shorter than that.
    const startedAt = await $.fs.stat(`${dir}/agent-${id}.meta.json`).then(s => s.mtimeMs, () => Date.now())
    const log = await $.fs.read(`${dir}/agent-${id}.jsonl`).catch(() => '')
    const actions = new Set([...log.matchAll(COUNTED)].map(m => m[1])).size
    const flow = { run: record.runId, ...(record.workflowName ? { name: record.workflowName } : {}), ...(j.phase ? { phase: j.phase } : {}) }
    await update($, crew, c =>
      patch(join(c, { id, description: j.label ?? id, type: 'workflow', status: 'running' }), id, () => ({ actions, startedAt, flow })),
    )
    return
  }
}

// What it thinks over after each kind of action, in a few words: only what it really just did.
const AFTER: Record<string, (d: string) => string> = {
  Lit: d => `J’analyse ${d}`,
  Cherche: () => 'Je trie les résultats',
  Code: d => `Je vérifie ${d}`,
  Écrit: d => `Je relis ${d}`,
  Lance: () => 'Je lis le résultat',
  Teste: () => 'Je lis les tests',
  Installe: () => 'Installé, je continue',
  Déplace: () => 'Je vérifie le déplacement',
  Copie: () => 'Je vérifie la copie',
  Supprime: () => 'Je vérifie la suppression',
  Navigue: d => `Je lis ${d}`,
  Utilise: () => 'Je lis le retour',
}

// The bubble's phrases: what it says it is doing (else what it just did), the step it is on and the next one when it keeps
// a list, else its task. Never the person's own words: quoted back, typos and all, they said nothing of what it does.
const musings = (x: Loop, task: string, start = 'Je lis ma consigne') => {
  const out: string[] = []
  const last = x.recent?.[0]
  const after = last ? (AFTER[last.verb] ?? AFTER.Utilise!)(cut(last.detail ?? '', 30)) : start
  out.push(x.said ?? after)
  const todo = x.todo
  if (todo?.current) out.push(cut(`Étape ${Math.min(todo.done + 1, todo.total)}/${todo.total} : ${todo.current}`, 80))
  if (todo?.next) out.push(`Puis : ${cut(todo.next, 70)}`)
  if (out.length < 2 && x.said) out.push(after)
  if (out.length < 2 && task) out.push(cut(task, 80))
  return out
}

// The first sentence of a text, plain: no markdown marks, cut at its end where it comes soon enough.
const sentenceOf = (text: string) => {
  const line = text.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim()
  const end = line.search(/[.:!?](\s|$)/)
  return cut(end > 0 ? line.slice(0, end) : line, 90)
}

// The app's task list after one update_plan call: a whole new list, or steps advanced, done or started.
const planned = (plan: PlanItem[] | undefined, i: { items?: unknown; advance?: unknown; done?: unknown; start?: unknown }): PlanItem[] => {
  if (Array.isArray(i.items)) return i.items.map(x => ({ content: str((x as PlanItem).content), status: str((x as PlanItem).status) }))
  const p = (plan ?? []).map(x => ({ ...x }))
  if (i.advance === true) {
    const at = p.findIndex(x => x.status === 'in_progress')
    if (at >= 0) p[at]!.status = 'completed'
    const next = p.find(x => x.status === 'pending')
    if (next) next.status = 'in_progress'
  }
  if (Array.isArray(i.done)) for (const n of i.done) if (typeof n === 'number' && p[n - 1]) p[n - 1]!.status = 'completed'
  if (typeof i.start === 'number' && p[i.start - 1]) p[i.start - 1]!.status = 'in_progress'
  return p
}

// The start of a prompt, on one line, cut at a sentence end where it can.
const briefOf = (prompt: string) => {
  const line = prompt.replace(/\s+/g, ' ').trim()
  const end = line.slice(0, 160).search(/[.!?](\s|$)/)
  return end > 30 ? line.slice(0, end + 1) : cut(line, 140)
}

type Todo = { content: string; status: string; activeForm?: string }
// The list of a TodoWrite call: how much is done, the step under way and the one after it.
const fromTodos = (todos: Todo[]) => {
  const at = todos.findIndex(t => t.status === 'in_progress')
  const current = at >= 0 ? todos[at]!.activeForm || todos[at]!.content : undefined
  const next = todos.slice(at + 1).find(t => t.status === 'pending')?.content
  return {
    done: todos.filter(t => t.status === 'completed').length,
    total: todos.length,
    ...(current ? { current } : {}),
    ...(next ? { next } : {}),
  }
}

const VERBS: Record<string, { color: string; icon?: Icon; pose: Pose }> = {
  Lit: { color: '#5B8DEF', icon: 'book', pose: 'read' },
  Cherche: { color: '#3FB9A6', icon: 'search', pose: 'search' },
  Code: { color: '#A371F7', icon: 'code', pose: 'code' },
  Écrit: { color: '#DB61A2', icon: 'pencil', pose: 'write' },
  Lance: { color: '#E08A3C', icon: 'terminal', pose: 'run' },
  Teste: { color: '#57AB5A', icon: 'flask', pose: 'test' },
  Installe: { color: '#B08355', icon: 'box', pose: 'install' },
  Déplace: { color: '#D29922', icon: 'folder', pose: 'move' },
  Copie: { color: '#D29922', icon: 'copy', pose: 'copy' },
  Supprime: { color: '#F47067', icon: 'trash', pose: 'trash' },
  Navigue: { color: '#58A6FF', icon: 'globe', pose: 'browse' },
  Utilise: { color: '#8B949E', pose: 'work' },
  Réfléchit: { color: '#8B949E', pose: 'think' },
  Attend: { color: '#D9A33A', icon: 'hourglass', pose: 'wait' },
  Terminé: { color: '#3FB950', icon: 'check', pose: 'done' },
  Arrêté: { color: '#8B949E', icon: 'bang', pose: 'fail' },
  Échec: { color: '#E5534B', icon: 'bang', pose: 'fail' },
  'Au repos': { color: '#8B949E', icon: 'zzz', pose: 'idle' },
}

const TYPES: Record<string, { label: string; color: string }> = {
  'general-purpose': { label: 'GÉNÉRAL', color: '#E08A3C' },
  Explore: { label: 'EXPLORE', color: '#5B8DEF' },
  Plan: { label: 'PLAN', color: '#A371F7' },
  'claude-code-guide': { label: 'GUIDE', color: '#3FB9A6' },
  fork: { label: 'COPIE', color: '#DB61A2' },
  workflow: { label: 'WORKFLOW', color: '#D9A33A' },
}
const PALETTE = ['#5B8DEF', '#A371F7', '#E08A3C', '#3FB9A6', '#DB61A2', '#D9A33A']
const typeOf = (t: string) =>
  TYPES[t] ?? { label: t.toUpperCase(), color: PALETTE[[...t].reduce((h, ch) => h + ch.charCodeAt(0), 0) % PALETTE.length]! }

// Bigger model, bigger Claude; more effort, a little bigger still.
const SIZES: [RegExp, number][] = [[/fable/i, 1.1], [/opus/i, 1], [/sonnet/i, 0.86], [/haiku/i, 0.72]]
const BONUS: Record<string, number> = { low: -0.06, medium: 0, high: 0.05, xhigh: 0.09, max: 0.13 }
const sizeOf = (model?: string, effort?: string) =>
  Math.round(((SIZES.find(([r]) => r.test(model ?? ''))?.[1] ?? 0.86) + (BONUS[effort ?? ''] ?? 0)) * 100) / 100

// The effort's word and its color, from cool to hot. The top of the scale is the rainbow, turning.
const RAINBOW_COLOR = 'rainbow'
const EFFORTS: Record<string, { label: string; color: string }> = {
  low: { label: 'Bas', color: '#4C9AFF' },
  medium: { label: 'Moyen', color: '#E8B923' },
  high: { label: 'Élevé', color: '#F0842C' },
  xhigh: { label: 'Extra', color: '#E5484D' },
  max: { label: 'Max', color: RAINBOW_COLOR },
}

const modelName = (id?: string) => {
  if (!id) return 'Claude'
  const m = /(fable|opus|sonnet|haiku)[-_ ]?(\d+)(?:[-.](\d+))?/i.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1).toLowerCase()} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const base = (p: string) => p.split(/[\\/]/).pop() || p
const host = (u: string) => {
  try {
    return new URL(u).hostname
  } catch {
    return u
  }
}
const cut = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
// A workflow agent's label as its script spelled it ('relay:fix'), read as words ('relay · fix'); a drive's colon stays.
const labelOf = (label: string) => label.replace(/\s*:(?![\\/])\s*/g, ' · ')
const short = (n: number) =>
  (n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1).replace('.', ',')}M`
    : n >= 1_000
      ? `${(n / 1_000).toFixed(1).replace('.', ',')}k`
      : String(n)
  ).replace(/,0(?=[kM]$)/, '')
const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s >= 3600
    ? `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
    : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Files whose editing is coding, not writing.
const CODE = /\.(tsx?|jsx?|mjs|cjs|py|java|kt|cs|c|cc|cpp|h|hpp|go|rs|rb|php|swift|sh|ps1|sql|css|scss|html?|vue|svelte|json|ya?ml|toml|xml|gradle)$/i

// What a command does, by its first word or the first one after ; & | or (. The first that matches wins.
const SHELL: [RegExp, string][] = [
  [/(^|[;&|(])\s*(rm|rmdir|del|erase|rd|unlink|shred|trash|remove-item|ri|git\s+rm)\b/i, 'Supprime'],
  [/(^|[;&|(])\s*(mv|move|move-item|mi|ren|rename|rename-item|rni|git\s+mv)\b/i, 'Déplace'],
  [/(^|[;&|(])\s*(cp|copy|xcopy|robocopy|copy-item|cpi|rsync|scp)\b/i, 'Copie'],
  [/\b(npm|pnpm|yarn|bun|pip3?|uv|poetry|cargo|gem|go|apt(-get)?|brew|choco|winget|scoop|dotnet)\s+(install|add|i|ci|get)\b/i, 'Installe'],
  [/\b(test|pytest|jest|vitest|mocha|unittest)\b/i, 'Teste'],
]

const describe = (e: Record<string, unknown>): Activity => {
  switch (e.tool) {
    case 'Read':
      return { verb: 'Lit', detail: base(str(e.file_path)) }
    case 'Grep':
    case 'Glob':
      return { verb: 'Cherche', detail: str(e.pattern) }
    case 'WebSearch':
      return { verb: 'Cherche', detail: str(e.query) }
    case 'Edit':
    case 'Write':
      return { verb: CODE.test(str(e.file_path)) ? 'Code' : 'Écrit', detail: base(str(e.file_path)) }
    case 'NotebookEdit':
      return { verb: 'Code', detail: base(str(e.notebook_path)) }
    case 'Bash':
    case 'PowerShell': {
      const command = str(e.command)
      return { verb: SHELL.find(([r]) => r.test(command))?.[1] ?? 'Lance', detail: str(e.description) || command.split(/\s+/)[0] }
    }
    case 'WebFetch':
      return { verb: 'Navigue', detail: host(str(e.url)) }
    default:
      return { verb: 'Utilise', detail: str(e.tool) }
  }
}

// Applies a change to the main loop (no agent id) or to one subagent; an id it does not know is left alone.
const patch = (c: Crew, agentId: string | undefined, f: (x: Loop) => Partial<Loop>): Crew =>
  agentId === undefined
    ? { ...c, lead: { ...c.lead, ...f(c.lead) } }
    : { ...c, members: c.members.map(m => (m.id === agentId ? { ...m, ...f(m) } : m)) }

const join = (c: Crew, a: AgentInfo): Crew => {
  const known = c.members.find(m => m.id === a.id)
  if (known) {
    const back: Member = { ...known, status: 'running', activity: THINK }
    delete back.endedAt
    return { ...c, members: c.members.map(m => (m.id === a.id ? back : m)) }
  }
  const m: Member = {
    id: a.id,
    type: a.type,
    task: a.description,
    status: 'running',
    activity: THINK,
    actions: 0,
    context: 0,
    startedAt: Date.now(),
    turn: c.turns ?? 0,
  }
  const brief = briefs.get(a.description)
  if (brief !== undefined) m.brief = brief
  if (a.parentId !== undefined) m.parentId = a.parentId
  if (a.name !== undefined) m.name = a.name
  // Past MAX the oldest finished ones leave first: one at work always stays.
  let extra = c.members.length + 1 - MAX
  return { ...c, members: [...c.members, m].filter(x => x.status === 'running' || extra-- <= 0) }
}

// Subagents nested under their parent, in the order they started.
const tree = (members: Member[]) => {
  const ids = new Set(members.map(m => m.id))
  const out: { m: Member; depth: number }[] = []
  const walk = (parent: string | undefined, depth: number) => {
    for (const m of members) {
      const p = m.parentId !== undefined && ids.has(m.parentId) ? m.parentId : undefined
      if (p === parent) {
        out.push({ m, depth })
        walk(m.id, depth + 1)
      }
    }
  }
  walk(undefined, 0)
  return out
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

// How far along an agent is: its own list when it keeps one, else a guess from its actions that never reaches 100 % before it is done.
// shortcut: the guess only counts actions, swap for the agent's own list whenever it keeps one (it does then).
// typical: the actions the subagents already done in the session took, on average; a running one is expected to take as many.
// Without one done yet, the guess follows a curve, and it can overshoot a lot (1/17 then 1/1).
const totalOf = (m: Member, typical?: number) =>
  m.status !== 'running' ? m.actions : typical ? Math.max(typical, m.actions + 1) : undefined
const percentOf = (m: Member, typical?: number) => {
  const list = m.todo && m.todo.total > 0 ? m.todo : undefined
  const total = totalOf(m, typical)
  return m.status === 'done'
    ? 100
    : list
      ? Math.round((100 * list.done) / list.total)
      : total
        ? Math.min(90, Math.round((100 * m.actions) / total))
        : Math.round((90 * m.actions) / (m.actions + 15))
}
// Its actions over the ones it should take in all: the past ones' average, else the curve's guess; the real count once done.
const actionsOf = (m: Member, typical?: number) => {
  const pct = percentOf(m, typical)
  const total = totalOf(m, typical) ?? (pct > 0 ? Math.max(m.actions, Math.round((100 * m.actions) / pct)) : 0)
  return m.actions > 0 && total > 0 ? `${m.actions}/${total} ${total > 1 ? 'actions' : 'action'}` : plural(m.actions, 'action')
}

// The progress gauge, the usage bar's own: drawn in a frame that sizes the svg to its box, so percentages follow the real width.
const GREEN = '#3fb950'
const GAUGE_H = 14
// The desktop caps the frame at its box (max-width: 100%), so this only has to exceed any column.
const GAUGE_MAX_W = 1500
const gauge = (percent: number, color = GREEN) =>
  `<svg xmlns="http://www.w3.org/2000/svg"><rect y="3" width="100%" height="8" rx="4" fill="gray" fill-opacity="0.25"/><rect y="3" width="${Math.max(0, Math.min(100, percent))}%" height="8" rx="4" fill="${color}"/></svg>`

// The window behind the desks: the light of the hour where the PC is (Paris until found), and the weather, asked of Open-Meteo (free, no account)
// at most every 30 min for all conversations together through the store, and trusted 3 h; without it, a clear sky.
// It is only drawn, never written.
const METEO_KEY = 'meteo'
const METEO_EVERY = 30 * 60_000
const METEO_TRUST = 3 * 3_600_000
type Meteo = { code?: number; at?: number; askedAt?: number; where?: string }
let sky: Sky = { phase: phaseAt(Date.now()), weather: 'clair' }
// The minute timer, cancelled when session.start runs again so only one ever runs.
let minute: { cancel: () => void } | undefined

// Where the PC is, from its IP address (ipwho.is, free, no key): the town roughly, the VPN's town behind a VPN.
// Asked once a day for all conversations together, again after 30 min when it did not answer; Paris until then.
// Set to false to never send the IP address to ipwho.is: the window then follows LAT / LON of sky.ts.
const FIND_TOWN = true
const PLACE ='https://ipwho.is/?fields=success,latitude,longitude'
const PLACE_KEY = 'lieu'
const PLACE_EVERY = 24 * 3_600_000
type Place = { lat?: number; lon?: number; askedAt?: number }

const locate = async ($: EngineInterface, now: number) => {
  if (!FIND_TOWN) return undefined
  const kept = (await $.store.get(PLACE_KEY)) as Place | undefined
  const wait = kept?.lat === undefined ? METEO_EVERY : PLACE_EVERY
  if (kept?.askedAt !== undefined && now - kept.askedAt < wait) return kept
  // Claimed before asking, like the weather.
  await $.store.set(PLACE_KEY, { ...kept, askedAt: now })
  try {
    const r = await $.http.fetch(PLACE)
    if (r.ok) {
      const j = JSON.parse(r.text) as { success?: unknown; latitude?: unknown; longitude?: unknown }
      const { latitude: lat, longitude: lon } = j
      if (j.success === true && typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        const fresh: Place = { lat, lon, askedAt: now }
        await $.store.set(PLACE_KEY, fresh)
        return fresh
      }
    }
  } catch {
    // Offline or refused: the last place found stands.
  }
  return kept
}

const meteo = async ($: EngineInterface, now: number, lat: number, lon: number) => {
  const where = `${lat},${lon}`
  const kept = (await $.store.get(METEO_KEY)) as Meteo | undefined
  if (kept?.askedAt !== undefined && kept.where === where && now - kept.askedAt < METEO_EVERY) return kept
  // Claimed before asking, so the other conversations take this answer instead of asking too.
  await $.store.set(METEO_KEY, { ...kept, askedAt: now, where })
  let code: unknown
  try {
    const r = await $.http.fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`)
    if (r.ok) code = (JSON.parse(r.text) as { current?: { weather_code?: unknown } }).current?.weather_code
  } catch {
    // Offline or refused: the last answer stands while it is trusted.
  }
  if (typeof code !== 'number') return kept
  const fresh: Meteo = { code, at: now, askedAt: now, where }
  await $.store.set(METEO_KEY, fresh)
  return fresh
}

// Each minute: the light and the weather where the PC is, redrawn only when either changed.
const look = async ($: EngineInterface) => {
  const now = await $.clock.now()
  const p = await locate($, now).catch(() => undefined)
  const lat = p?.lat ?? LAT
  const lon = p?.lon ?? LON
  const m = await meteo($, now, lat, lon).catch(() => undefined)
  const next: Sky = { phase: phaseAt(now, lat, lon), weather: m?.at !== undefined && now - m.at < METEO_TRUST ? weatherOf(m.code) : 'clair' }
  if (next.phase === sky.phase && next.weather === sky.weather) return
  sky = next
  $.ui.invalidate('ui.render')
}

// Every drawing is an image: a frame (isInteractive) reloads, blank for a moment, whenever its markup changes, and the panel
// blinked; an image keeps the old drawing until the new one is ready, and still plays its animations. A new drawing starts its
// animation over, though, so a tool's scene is drawn only once it has run a second, and the bubble's thoughts move on at most
// every 8 seconds; quick reads and searches leave the drawings as they were.
const SCENE_AFTER = 1000
const THOUGHTS_EVERY = 8000
// The tool each loop's scene waits for: only the latest one may show its scene.
const awaited = new Map<string, symbol>()
// The tools' verbs, drawn through `scene`; the other activities (waiting, resting, finished) are drawn at once.
const TOOL_VERBS = new Set(['Lit', 'Cherche', 'Code', 'Écrit', 'Lance', 'Teste', 'Installe', 'Déplace', 'Copie', 'Supprime', 'Navigue', 'Utilise'])

async function track($: EngineInterface, e: { tool: string; agentId?: string }, next: (e: never) => Promise<unknown>) {
  const key = e.agentId ?? 'main'
  void adopt($, e.agentId)
  pending.set(key, (pending.get(key) ?? 0) + 1)
  const activity = describe(e)
  const now = await $.clock.now().catch(() => Date.now())
  await update($, crew, c =>
    patch(c, e.agentId, x => ({
      activity,
      scene: THINK,
      actions: x.actions + 1,
      ...(x.recentAt === undefined || now - x.recentAt >= THOUGHTS_EVERY
        ? { recent: [activity, ...(x.recent ?? [])].slice(0, 3), recentAt: now }
        : {}),
    })),
  )
  const mine = Symbol(key)
  awaited.set(key, mine)
  $.clock.after(SCENE_AFTER, () => {
    if (awaited.get(key) === mine) void update($, crew, c => patch(c, e.agentId, () => ({ scene: activity }))).catch(() => {})
  })
  try {
    return await next(e as never)
  } finally {
    if (awaited.get(key) === mine) awaited.delete(key)
    const left = Math.max(0, (pending.get(key) ?? 1) - 1)
    pending.set(key, left)
    if (left === 0) await update($, crew, c => patch(c, e.agentId, () => ({ activity: THINK })))
  }
}

// Watching must never block a tool: if tracking fails, the call goes on as if the mod were not there.
const pass = ($: EngineInterface, e: never, next: (e: never) => Promise<unknown>) => next(e)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'equipe',
      description: "Ouvre le panneau Travail d'équipe : Claude et ses sous-agents, chacun à son bureau",
      // Opens at once, even while agents are working.
      immediate: true,
    })
    // Every conversation starts with the panel, even with no subagent yet. Not awaited: with no surface attached, it waits for one.
    void $.ui.open({ id: PANE, title: TITLE })
    // The sky in the windows, now and then every minute.
    minute?.cancel()
    $.clock.after(10, () => void look($).catch(() => {}))
    minute = $.clock.every(60_000, () => void look($).catch(() => {}))
    // Agents already at work when the mod loads (an enable or a reload mid-session) started before it could hear them.
    const working = (await $.agent.list()).filter(a => ['pending', 'running', 'waiting'].includes(a.status))
    await update($, crew, c => working.filter(a => !c.members.some(m => m.id === a.id)).reduce(join, c))
    return next(e)
  })

  on('command.run', { command: 'equipe' }, async $ => {
    const opened = await $.ui.open({ id: PANE, title: TITLE })
    return {
      text: opened.isPlaced ? `Panneau ${TITLE} ouvert.` : `Le panneau ${TITLE} n'a pas pu s'afficher : ${opened.reason}`,
    }
  })

  // The "Équipe" button of the usage bar: opening here, mid-turn too, then taking the press so its fallback does not run.
  on('ui.press', async ($, e, next) => {
    if (e.plugin !== BAR.plugin || e.element !== BAR.element) return next(e)
    void $.ui.open({ id: PANE, title: TITLE })
    return { element: e.element }
  })

  // The prompt is noted before the spawn goes on, by the description the agent will be listed under; it only looks.
  on('agent.spawn', async ($, e, next) => {
    const brief = briefOf(e.prompt)
    briefs.set(e.description, brief)
    if (briefs.size > MAX) briefs.delete(briefs.keys().next().value!)
    // One already on the roster under that description gets it too.
    await update($, crew, c => ({
      ...c,
      members: c.members.map(m => (m.status === 'running' && m.task === e.description && !m.brief ? { ...m, brief } : m)),
    }))
    const r = await next(e)
    // A workflow's agents are on no list: they join here, under their label, then learn the workflow's name and their phase.
    if (e.workflow && r.agentId) {
      const id = r.agentId
      const run = e.workflow.runId
      await update($, crew, c =>
        patch(join(c, { id, description: e.description, type: 'workflow', status: 'running' }), id, () => ({ model: r.model, flow: { run } })),
      )
      unplaced.set(id, run)
      void runOf($, run, e.tool_use_id).then(() => place($, run))
    }
    return r
  }).catch(pass)

  // An agent's own task list, Claude's too: how much is checked off, and what it is on.
  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    const todos = (e as unknown as { todos?: Todo[] }).todos
    if (Array.isArray(todos)) await update($, crew, c => patch(c, e.agentId, () => ({ todo: fromTodos(todos) })))
    return next(e)
  }).catch(pass)
  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    await update($, crew, c => patch(c, e.agentId, x => ({ todo: { done: x.todo?.done ?? 0, total: (x.todo?.total ?? 0) + 1 } })))
    return next(e)
  }).catch(pass)
  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const t = e as unknown as { status?: string; activeForm?: string; subject?: string }
    if (t.status)
      await update($, crew, c =>
        patch(c, e.agentId, x => {
          const done = x.todo?.done ?? 0
          const total = x.todo?.total ?? 0
          if (t.status === 'completed') return { todo: { done: done + 1, total: Math.max(total, done + 1) } }
          if (t.status === 'deleted') return { todo: { done, total: Math.max(done, total - 1) } }
          const current = t.activeForm || t.subject
          return t.status === 'in_progress' && current ? { todo: { done, total, current } } : {}
        }),
      )
    return next(e)
  }).catch(pass)

  // The roster does not wait on the Agent tool or a spawn's result: a hook a spawn is nested in does not hear the new agent's start.
  // The roster comes from $.agent.list() when each agent's turn starts; a workflow's agents, which it never lists, join at their spawn,
  // or at their first call when they were already at work as the mod loaded.
  on('turn.start', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) {
      // Each new message opens the panel, even one closed by hand; not awaited, so the turn does not wait for it to be drawn.
      void $.ui.open({ id: PANE, title: TITLE })
      // A new message: what the lead thinks over, says and plans starts again from it.
      // A finished subagent leaves the panel at the fifth message after the one it was launched in.
      await update($, crew, c => {
        const { said: _said, todo: _todo, plan: _plan, ...lead } = c.lead
        const turns = (c.turns ?? 0) + 1
        const members = c.members.filter(m => m.status === 'running' || turns - (m.turn ?? 0) < 5)
        return { ...c, turns, members, lead: { ...lead, isWorking: true, activity: THINK, recent: [] } }
      })
    } else {
      const id = e.agentId
      const info = (await $.agent.list()).find(a => a.id === id)
      if (info) await update($, crew, c => join(c, info))
    }
    return r
  })

  on('turn.step', async function* ($, e, next) {
    seek($, e.agentId)
    void adopt($, e.agentId)
    const effort = e.effort === undefined ? undefined : String(e.effort)
    await update($, crew, c => patch(c, e.agentId, () => (effort === undefined ? { model: e.model } : { model: e.model, effort })))
    const r = yield* next(e)
    const u = r.usage
    if (u) {
      const held = u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens + u.output_tokens
      await update($, crew, c => patch(c, e.agentId, () => ({ context: held })))
    }
    // What it says it does, in its own words, before its tool calls.
    const said = sentenceOf(r.answer ?? '')
    if (said) await update($, crew, c => patch(c, e.agentId, () => ({ said })))
    if (e.agentId === undefined) {
      // The app's task list: the step under way and the one after it.
      const calls = (r.toolUses ?? []).filter(t => t.name.endsWith('ccd_turn__update_plan'))
      if (calls.length > 0)
        await update($, crew, c => {
          const plan = calls.reduce((p, t) => planned(p, (t.input ?? {}) as Record<string, unknown>), c.lead.plan)
          return { ...c, lead: { ...c.lead, plan, todo: fromTodos(plan) } }
        })
      // The model's window, for the context gauge: the status line's own figures, free to read.
      const usage = await $.session.usage().catch(() => undefined)
      const window = usage?.context.window
      if (window && window > 0)
        await update($, crew, c => ({ ...c, lead: { ...c.lead, window, ...(usage.context.tokens ? { context: usage.context.tokens } : {}) } }))
    }
    return r
  })

  // One hook per tool, spelled out: a hook on every tool would also wrap the Agent tool.
  on('tool.call', { tool: 'Read' }, track).catch(pass)
  on('tool.call', { tool: 'Grep' }, track).catch(pass)
  on('tool.call', { tool: 'Glob' }, track).catch(pass)
  on('tool.call', { tool: 'Edit' }, track).catch(pass)
  on('tool.call', { tool: 'Write' }, track).catch(pass)
  on('tool.call', { tool: 'NotebookEdit' }, track).catch(pass)
  on('tool.call', { tool: 'Bash' }, track).catch(pass)
  on('tool.call', { tool: 'PowerShell' }, track).catch(pass)
  on('tool.call', { tool: 'WebFetch' }, track).catch(pass)
  on('tool.call', { tool: 'WebSearch' }, track).catch(pass)

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    seek($, e.agentId)
    const end: Activity =
      e.reason === 'answer' ? { verb: 'Terminé' } : e.reason === 'aborted' ? { verb: 'Arrêté' } : { verb: 'Échec' }
    await update($, crew, c =>
      e.agentId === undefined
        ? { ...c, lead: { ...c.lead, isWorking: false, activity: IDLE } }
        : {
            ...c,
            members: c.members.map(m =>
              m.id === e.agentId
                ? { ...m, status: e.reason === 'answer' ? 'done' : 'failed', activity: end, endedAt: Date.now() }
                : m,
            ),
          },
    )
    return r
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Svg } = $.ui.resolve(e) as ReturnType<typeof $.ui.resolve> & {
      Svg?: (props: { source: string; alt: string; width?: number; height?: number; isInteractive?: boolean }) => JSX.Element
    }
    // A terminal leaves drawings out: the bubble and the gauge are said in characters there.
    const inWords = !Svg || e.surface === 'terminal'
    const c = await read($, crew)
    const now = Date.now()
    const busy = c.members.filter(m => m.status === 'running')
    // The ones launched together stay at their desk once done, until the last of them ends: then they go down together,
    // one move instead of one per agent, each pushing the rows below it up.
    const live = c.members.filter(m => m.status === 'running' || busy.some(r => Math.abs(r.startedAt - m.startedAt) <= BATCH_MS))
    // The ones that finished, the latest first.
    const old = c.members.filter(m => !live.includes(m)).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
    const running = busy.length
    // How many actions a subagent takes here, from the ones already done: what a running one is expected to take.
    const finished = c.members.filter(m => m.status === 'done' && m.actions > 0)
    const typical = finished.length > 0 ? Math.round(finished.reduce((s, m) => s + m.actions, 0) / finished.length) : undefined
    const lead: Activity =
      c.lead.isWorking && running > 0
        ? { verb: 'Attend', detail: plural(running, 'sous-agent') }
        : c.lead.isWorking
          ? c.lead.activity
          : running > 0
            ? { verb: 'Au repos', detail: `${plural(running, 'sous-agent')} en arrière-plan` }
            : IDLE

    // An image does not play the animations, a frame does; the old ones stay still, and smaller.
    const leadThoughts = c.lead.isWorking ? musings(c.lead, '', 'Je lis ta demande') : []

    // The live ones sit in their room, its window on the sky of the hour; the old ones at a bare desk.
    const sprite = (alt: string, x: Loop, a: Activity, isLead = false, isOld = false, isSmall = false, isCell = false) => {
      // A tool's own scene only once it has run a second (SCENE_AFTER): until then the drawing stays as it was.
      const drawn = TOOL_VERBS.has(a.verb) ? (x.scene ?? THINK) : a
      const v = VERBS[drawn.verb] ?? VERBS.Utilise!
      // A halo of its effort's color glows around it, the rainbow turning for the top one.
      const effort = EFFORTS[x.effort ?? '']
      const glow = effort ? { glow: effort.color } : {}
      const art = clawd({
        scale: sizeOf(x.model, x.effort),
        pose: v.pose,
        accent: v.color,
        isLead,
        ...glow,
        ...(v.icon ? { icon: v.icon } : {}),
        ...(isOld ? {} : { room: true, sky }),
      })
      if (!Svg) return <Text color="#D97757">▟█▙</Text>
      // The lead takes 40 % of the row and scales to it; a subagent keeps a small fixed room, so its card stays short.
      // A desk of the grid: its room scales to its cell.
      return isCell ? (
        <Svg source={art} alt={alt} />
      ) : isOld ? (
        <Svg source={art} alt={alt} width={64} height={43} />
      ) : isSmall ? (
        <Svg source={art} alt={alt} width={96} height={64} />
      ) : (
        <Box width="40%" flexShrink={0} alignItems="center">
          <Svg source={art} alt={alt} />
        </Box>
      )
    }
    // What it thinks over, in a bubble beside its drawing, typed out phrase after phrase. Its room is kept the whole time,
    // empty while Claude rests: in and out with each message, it pushed the whole panel up and down.
    const bubble = (thoughts: string[]) => {
      if (!Svg || inWords) return null
      const b = say(thoughts.length > 0 ? thoughts : [''])
      return thoughts.length > 0 ? (
        <Svg source={b.source} alt={`Pense : ${thoughts.join(' · ')}`} width={b.width} height={b.height} />
      ) : (
        <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${b.width}" height="${b.height}"/>`} alt="Bulle vide" width={b.width} height={b.height} />
      )
    }
    // Where there is no drawing, the bubble's first phrase is said in words.
    const said = (a: Activity, thoughts: string[]) =>
      inWords && a.verb === THINK.verb && thoughts.length > 0 && <Text italic dimColor>{`💭 ${thoughts[0]}`}</Text>
    const doing = (a: Activity) => (
      <Text>
        <Text bold color={VERBS[a.verb]?.color}>
          {a.verb}
        </Text>
        {a.detail ? <Text dimColor>{` ${cut(a.detail)}`}</Text> : ''}
      </Text>
    )
    // The effort's word in its color. The rainbow turns in an SVG of its own; without Svg it is red, the hottest.
    const effortWord = (level?: string) => {
      const effort = EFFORTS[level ?? '']
      if (!effort) return null
      if (effort.color !== RAINBOW_COLOR) {
        return (
          <Text bold color={effort.color}>
            {effort.label}
          </Text>
        )
      }
      if (Svg) {
        const word = rainbowWord(effort.label)
        return <Svg source={word.source} alt={effort.label} width={word.width} height={word.height} />
      }
      return (
        <Text bold color={RAINBOW[0]}>
          {effort.label}
        </Text>
      )
    }
    const modelLine = (x: Loop) => (
      // Wraps as a whole: in a narrow column the effort goes under the model instead of over it.
      <Box flexDirection="row" flexWrap="wrap" alignItems="center">
        <Text dimColor wrap="truncate-end">{modelName(x.model)}</Text>
        {EFFORTS[x.effort ?? ''] ? <Text dimColor>{' · '}</Text> : ''}
        {effortWord(x.effort)}
      </Box>
    )
    // Drawn like the usage bar's gauges: a rounded track that takes the width left, the share in green.
    const progress = (m: Member) => {
      if (m.status === 'failed') return null
      const list = m.todo && m.todo.total > 0 ? m.todo : undefined
      const pct = percentOf(m, typical)
      const label = list || m.status === 'done' ? `${pct} %` : `≈ ${pct} %`
      const alt = list ? `progression : ${pct} % des tâches faites` : `progression : ${label}${m.status === 'done' ? '' : ' (estimation)'}`
      const filled = Math.round(pct / 10)
      return (
        <Box flexDirection="column">
          <Box flexDirection="row" alignItems="center" gap="xs">
            {Svg && !inWords ? (
              <Box flexGrow={1} width={0}>
                <Svg source={gauge(pct)} alt={alt} width={GAUGE_MAX_W} height={GAUGE_H} />
              </Box>
            ) : (
              <Text>
                <Text color={GREEN}>{'█'.repeat(filled)}</Text>
                <Text dimColor>{'░'.repeat(10 - filled)}</Text>
              </Text>
            )}
            <Text>{label}</Text>
            {list && <Text dimColor>{`${list.done}/${list.total} tâches`}</Text>}
          </Box>
          {list?.current && m.status === 'running' && <Text dimColor>{`En cours : ${cut(list.current, 40)}`}</Text>}
        </Box>
      )
    }
    const row = ({ m, depth }: { m: Member; depth: number }, isOld = false) => {
      const t = typeOf(m.type)
      // A workflow's agent: its label in words, one line on where it stands in the workflow, no prompt; its bubble says only what it does.
      const task = m.flow ? labelOf(m.task) : m.task
      const where = m.flow ? [m.flow.phase && `Phase ${m.flow.phase}`, m.flow.name].filter(Boolean).join(' · ') : ''
      const thoughts = isOld ? [] : musings(m, m.flow ? '' : m.task)
      return (
        <Box key={m.id} flexDirection="row" alignItems="center" gap="sm" paddingLeft={Math.min(depth, 4) * 3}>
          {depth > 0 && <Text dimColor>└</Text>}
          {sprite(`${t.label} : ${task}`, m, m.activity, false, isOld, true)}
          {/* No minimum width: a line cut with an ellipsis shrinks with the column instead of widening it. */}
          <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
            <Box flexDirection="row" alignItems="center">
              <Text bold color={t.color}>
                {m.name ? `${t.label} · ${m.name}` : t.label}
              </Text>
              <Text dimColor>{' · '}</Text>
              {modelLine(m)}
            </Box>
            {/* Compact card: the task on one line, its thought in words instead of a bubble, no brief. */}
            <Text dimColor={m.status !== 'running'} wrap="truncate-end">
              {task}
            </Text>
            {where && (
              <Text dimColor wrap="truncate-end">
                {where}
              </Text>
            )}
            {doing(m.activity)}
            {m.status === 'running' && thoughts.length > 0 && (
              <Text italic dimColor wrap="truncate-end">{`💭 ${thoughts[0]}`}</Text>
            )}
            {/* Done but still at its desk: its thought line stays, so its card keeps its height. */}
            {!isOld && m.status !== 'running' && (
              <Text italic dimColor wrap="truncate-end">{m.status === 'done' ? '💭 J’ai fini' : '💭 Je me suis arrêté'}</Text>
            )}
            {progress(m)}
            <Text dimColor>
              {`${actionsOf(m, typical)} · ${clock((m.endedAt ?? now) - m.startedAt)}`}
            </Text>
          </Box>
        </Box>
      )
    }

    // With drawings, the subagents sit three desks a row: the room, its task, its model and effort, what it does and what it thinks.
    // As many desks a row as the panel's width holds, by TWO_FROM and THREE_FROM at the top of the file.
    const width = e.props.bodyColumns
    const COLUMNS = width >= THREE_FROM ? 3 : width >= TWO_FROM ? 2 : 1
    const cell = (m: Member) => {
      const t = typeOf(m.type)
      const task = m.flow ? labelOf(m.task) : m.task
      const thoughts = m.status === 'running' ? musings(m, m.flow ? '' : m.task) : []
      return (
        <Box key={m.id} width={`${Math.floor(100 / COLUMNS)}%`} flexDirection="column" paddingX={1}>
          {sprite(`${t.label} : ${task}`, m, m.activity, false, false, false, true)}
          {/* The full card of the list, under the drawing: type, model and effort, task, action, thought, progress, actions and time. */}
          {/* Type, then model and effort, each on its own line: side by side they ran over each other in a narrow column. */}
          <Text bold color={t.color} wrap="truncate-end">
            {m.name ? `${t.label} · ${m.name}` : t.label}
          </Text>
          {modelLine(m)}
          <Text dimColor={m.status !== 'running'} wrap="truncate-end">
            {task}
          </Text>
          {doing(m.activity)}
          {thoughts.length > 0 && <Text italic dimColor wrap="truncate-end">{`💭 ${thoughts[0]}`}</Text>}
          {m.status !== 'running' && (
            <Text italic dimColor wrap="truncate-end">{m.status === 'done' ? '💭 J’ai fini' : '💭 Je me suis arrêté'}</Text>
          )}
          {progress(m)}
          <Text dimColor wrap="truncate-end">
            {`${actionsOf(m, typical)} · ${clock((m.endedAt ?? now) - m.startedAt)}`}
          </Text>
        </Box>
      )
    }
    const grid = (ms: Member[], key: string) =>
      Array.from({ length: Math.ceil(ms.length / COLUMNS) }, (_, i) => (
        <Box key={`${key}${i}`} flexDirection="row">
          {ms.slice(COLUMNS * i, COLUMNS * i + COLUMNS).map(cell)}
        </Box>
      ))

    // What Claude holds in mind, as a share of its model's window: green, then yellow from 50 %, orange from 70 %, red from 85 %.
    const contextGauge = () => {
      const { context, window } = c.lead
      if (context <= 0) return null
      if (!window) return <Text dimColor>{`contexte ${short(context)}`}</Text>
      const pct = Math.round((100 * context) / window)
      const color = pct < 50 ? GREEN : pct < 70 ? '#D4A72C' : pct < 85 ? '#E08A3C' : '#E5534B'
      const filled = Math.min(10, Math.round(pct / 10))
      return (
        <Box flexDirection="column">
          <Box flexDirection="row" alignItems="center" gap="xs">
            <Text dimColor>Contexte</Text>
            {Svg && !inWords ? (
              <Box flexGrow={1} width={0}>
                <Svg source={gauge(pct, color)} alt={`contexte : ${pct} % de la fenêtre`} width={GAUGE_MAX_W} height={GAUGE_H} />
              </Box>
            ) : (
              <Text>
                <Text color={color}>{'█'.repeat(filled)}</Text>
                <Text dimColor>{'░'.repeat(10 - filled)}</Text>
              </Text>
            )}
            <Text bold color={color}>{`${pct} %`}</Text>
          </Box>
          <Text dimColor>{`${short(context)} sur ${short(window)}${pct >= 70 ? ' · pense à /compact' : ''}`}</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="sm" paddingX={1}>
        <Box key="lead" flexDirection="row" alignItems="center" gap="sm" borderStyle="round" borderColor="#D97757" paddingX={1}>
          {sprite('Claude, le chef d’équipe', c.lead, lead, true)}
          {/* One thing per line, so nothing wraps mid-phrase in a narrow panel. */}
          <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
            {bubble(leadThoughts)}
            <Text bold color="#D97757">
              CLAUDE
            </Text>
            {modelLine(c.lead)}
            {doing(lead)}
            {c.lead.isWorking && said(lead, leadThoughts)}
            {contextGauge()}
          </Box>
        </Box>

        {inWords ? tree(live).map(r => row(r)) : grid(tree(live).map(r => r.m), 'live')}

        {old.length > 0 && <Text bold dimColor>{`Anciens sous-agents (${old.length})`}</Text>}
        {inWords ? tree(old).map(r => row(r, true)) : grid(old, 'old')}
      </Box>
    )
  })
}
