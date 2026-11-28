import { expect, mock, test } from 'claude-code/testing'

import { phaseAt, sunTimes, weatherOf } from '../hooks/sky'
import { say } from '../hooks/clawd'
import { languageOf } from '../hooks/words'

const PANE = {
  plugin: 'equipe-agents',
  component: 'Pane',
  requestId: 'equipe',
  props: {
    title: "Travail d'équipe",
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const usage = (input: number, output: number, model: string) => ({
  input_tokens: input,
  output_tokens: output,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  model,
})

// What the next model step answers and calls: nothing by default, set by the test that needs it.
const reply = { answer: '', toolUses: [] as any[] }

// Stands for the engine: the session, the commands, the roster, the turns, a model step, the tools and the panes.
const engine = (on: any, opens: string[] = [], titles: string[] = [], commands: string[] = []) => {
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('command.register', (_: any, e: any) => {
    commands.push(e.name)
    return { value: { command: e.name } }
  })
  on('ui.open', (_: any, e: any) => {
    opens.push(e.id)
    titles.push(e.title)
    return { value: { isPlaced: true } }
  })
  on('agent.list', () => ({
    value: [
      { id: 'a1', description: 'Map the auth flow', type: 'Explore', status: 'running' },
      { id: 'a2', description: 'Find mock data', type: 'general-purpose', status: 'running', parentId: 'a1' },
      { id: 'a3', description: 'Old job', type: 'Plan', status: 'completed' },
    ],
  }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.step', async function* (_: any, e: any) {
    return { turnId: e.turnId, index: e.index, answer: reply.answer, toolUses: reply.toolUses, stopReason: 'end_turn', usage: usage(12000, 400, e.model) }
  })
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
}

const step = async ($: any, turnId: string, model: string, effort: string, agentId?: string) => {
  const stream = $.turn.step({ turnId, index: 0, model, effort, messageCount: 1, ...(agentId ? { agentId } : {}) })
  for await (const _ of stream) {
    // drain
  }
}

const complete = ($: any, turnId: string, agentId?: string) =>
  $.turn.complete({ turnId, reason: 'answer', answer: 'ok', durationMs: 1000, isAborted: false, ...(agentId ? { agentId } : {}) })

test('Claude délègue : ses sous-agents apparaissent à leur bureau, sur chaque surface', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'refactor', turnId: 't0' })
  await step($, 't0', 'claude-opus-5-5', 'max')
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  await step($, 't1', 'claude-haiku-5-5', 'high', 'a1')
  await $.tool.call({ tool: 'Read', file_path: 'C:/projet/src/auth.ts', agentId: 'a1' })
  await $.turn.start({ text: 'mocks', turnId: 't2', agentId: 'a2' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /Attend/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /sous-agents \(/ })).toBeFalsy()
    expect(await ui.find({ type: 'Text', text: /^Opus 5\.5$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Map the auth flow' })).toBeTruthy()
    if (surface === 'terminal') {
      // In words, each one keeps its full card.
      expect(await ui.find({ type: 'Text', text: /EXPLORE/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^Haiku 5\.5$/ })).toBeTruthy()
      // The effort alone, without the word, in its own color: orange for high.
      expect((await ui.find({ type: 'Text', text: /^Élevé$/ }))?.props.color).toBe('#F0842C')
      expect(await ui.find({ type: 'Text', text: /^effort/ })).toBeFalsy()
      expect(await ui.find({ type: 'Text', text: /^1\/17 actions · \d+:\d\d$/ })).toBeTruthy()
      // The nested one sits under its parent.
      expect(await ui.find({ type: 'Text', text: '└' })).toBeTruthy()
    }
    if (surface === 'desktop') {
      // A desk of the grid: its drawing, then the full card, type, model and effort first.
      expect(await ui.find({ type: 'Text', text: /EXPLORE/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^Haiku 5\.5$/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^1\/17 actions · \d+:\d\d$/ })).toBeTruthy()
      const all = await ui.findAll({ type: 'Svg' })
      const word = all.filter(s => s.props.alt === 'Max')
      const sprites = all.filter(
        s => s.props.alt !== 'Max' && !String(s.props.alt).startsWith('progression') && !String(s.props.alt).startsWith('Pense'),
      )
      expect(sprites.length).toBe(3)
      // Opus at max effort is the biggest, Haiku at high effort smaller.
      expect(String(sprites[0]?.props.source)).toContain('scale(1.13)')
      expect(String(sprites[1]?.props.source)).toContain('scale(0.77)')
      // Each glows in its effort's color: orange for high, the rainbow turning for max; none drawn without an effort.
      expect(String(sprites[0]?.props.source)).toContain('type="rotate"')
      expect(String(sprites[0]?.props.source)).toContain('stop-color="#FF9500"')
      expect(String(sprites[1]?.props.source)).toContain('stop-color="#F0842C"')
      expect(String(sprites[2]?.props.source)).not.toContain('radialGradient')
      // The word Max runs the rainbow through its letters.
      expect(word.length).toBe(1)
      expect(String(word[0]?.props.source)).toContain('>Max</text>')
      expect(String(word[0]?.props.source)).toContain('gradientTransform')
      // Every drawing is an image, which plays its animations too: a frame went blank at each change.
      expect(all.every(s => !s.props.isInteractive)).toBe(true)
    }
    await ui.unmount()
  }
})

test('chaque conversation s’ouvre avec le panneau, et les sous-agents déjà au travail y sont', async ($, on) => {
  const opens: string[] = []
  engine(on, opens)
  // The desktop app starts a session before any surface is attached.
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  expect(opens).toEqual(['equipe'])

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Map the auth flow' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Find mock data' })).toBeTruthy()
  // A finished one the mod never saw is not brought back.
  expect(await ui.find({ type: 'Text', text: 'Old job' })).toBeFalsy()
  await ui.unmount()
})

test('le panneau s’ouvre à chaque nouveau message, même sans sous-agent, une seule fois par message', async ($, on) => {
  const opens: string[] = []
  engine(on, opens)
  await $.turn.start({ text: 'go', turnId: 't0' })
  expect(opens).toEqual(['equipe'])
  // Its subagents do not open it again: closed by hand during the message, it stays closed until the next one.
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  await $.turn.start({ text: 'mocks', turnId: 't2', agentId: 'a2' })
  expect(opens).toEqual(['equipe'])
  await complete($, 't0')
  await $.turn.start({ text: 'merci', turnId: 't3' })
  expect(opens).toEqual(['equipe', 'equipe'])
})

test('les sous-agents lancés ensemble gardent leur place une fois finis, puis passent ensemble dans « Anciens sous-agents »', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'go', turnId: 't0' })
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  await $.turn.start({ text: 'mocks', turnId: 't2', agentId: 'a2' })
  await complete($, 't1', 'a1')

  const sprites = async (ui: any) =>
    (await ui.findAll({ type: 'Svg' })).filter(
      (s: any) => !String(s.props.alt).startsWith('progression') && !String(s.props.alt).startsWith('Pense'),
    )
  // Done while the other one still works: it stays at its desk, in its room, so nothing below it moves.
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Anciens sous-agents/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: 'Terminé' })).toBeTruthy()
  let s = await sprites(ui)
  // Every desk of the grid scales to its cell.
  expect(s.map((x: any) => x.props.width)).toEqual([undefined, undefined, undefined])
  expect(String(s[1]?.props.source)).toContain('id="done"')
  await ui.unmount()

  // The last one done, both go down together: still and smaller, with their happy face: > <
  await complete($, 't2', 'a2')
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Anciens sous-agents (2)' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '💭 J’ai fini' })).toBeTruthy()
  s = await sprites(ui)
  expect(s.map((x: any) => x.props.width)).toEqual([undefined, undefined, undefined])
  expect(String(s[1]?.props.source)).toContain('M-11 -25.5l5 3.5')
  await ui.unmount()

  await complete($, 't0')
  await $.turn.start({ text: 'merci', turnId: 't3' })
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Aucun sous-agent en cours/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: 'Anciens sous-agents (2)' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Map the auth flow' })).toBeTruthy()
  await ui.unmount()
})

test('un sous-agent fini s’efface au cinquième message après celui qui l’a lancé', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'go', turnId: 't0' })
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  await complete($, 't1', 'a1')
  await complete($, 't0')
  const shown = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const found = await ui.find({ type: 'Text', text: 'Map the auth flow' })
    await ui.unmount()
    return !!found
  }
  expect(await shown()).toBe(true)
  await $.turn.start({ text: 'un', turnId: 't2' })
  expect(await shown()).toBe(true)
  await $.turn.start({ text: 'deux', turnId: 't3' })
  expect(await shown()).toBe(true)
  await $.turn.start({ text: 'trois', turnId: 't4' })
  await $.turn.start({ text: 'quatre', turnId: 't5' })
  expect(await shown()).toBe(true)
  await $.turn.start({ text: 'cinq', turnId: 't6' })
  expect(await shown()).toBe(false)
})

test('le nombre de bureaux par ligne suit la largeur du panneau', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'go', turnId: 't0' })
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  const cellWidth = async (bodyColumns: number) => {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'desktop' })
    const boxes = await ui.findAll({ type: 'Box' })
    await ui.unmount()
    return boxes.map((b: any) => b.props.width).find((w: unknown) => typeof w === 'string' && /^(100|50|33)%$/.test(w))
  }
  // One desk a row when narrow, two in between, three when wide, never four.
  expect(await cellWidth(30)).toBe('100%')
  expect(await cellWidth(55)).toBe('50%')
  expect(await cellWidth(90)).toBe('33%')
  expect(await cellWidth(200)).toBe('33%')
})

test('le total d’actions attendu suit les sous-agents déjà finis, puis devient le vrai à la fin', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'go', turnId: 't0' })
  await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
  await $.tool.call({ tool: 'Read', file_path: 'C:/projet/a.ts', agentId: 'a1' })
  await $.tool.call({ tool: 'Read', file_path: 'C:/projet/b.ts', agentId: 'a1' })
  await complete($, 't1', 'a1')
  await $.turn.start({ text: 'mocks', turnId: 't2', agentId: 'a2' })
  await $.tool.call({ tool: 'Read', file_path: 'C:/projet/c.ts', agentId: 'a2' })
  const line = async (re: RegExp) => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const found = await ui.find({ type: 'Text', text: re })
    await ui.unmount()
    return !!found
  }
  // The one done took 2 actions: the running one is expected to take as many, not a curve's 17.
  expect(await line(/^1\/2 actions · /)).toBe(true)
  await complete($, 't2', 'a2')
  expect(await line(/^1\/1 action · /)).toBe(true)
})

test('chaque action a sa scène : coder, écrire, ranger, copier, jeter, installer, tester…', async ($, on) => {
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: [{ id: 'a1', description: 'Ranger le projet', type: 'general-purpose', status: 'running' }] }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  // Each tool runs until the drawing has been read, so the pane shows the one under way.
  let reached = () => {}
  let release = () => {}
  on('tool.call', () => new Promise(done => ((release = () => done({ result: {} })), reached())))
  const clock = mock.clock(on)
  await $.turn.start({ text: 'go', turnId: 't0' })
  await $.turn.start({ text: 'range', turnId: 't1', agentId: 'a1' })

  const cases: [Record<string, string>, string, string][] = [
    [{ tool: 'Edit', file_path: 'C:/projet/src/app.ts' }, 'Code', 'code'],
    [{ tool: 'Write', file_path: 'C:/projet/README.md' }, 'Écrit', 'write'],
    [{ tool: 'Read', file_path: 'C:/projet/README.md' }, 'Lit', 'read'],
    [{ tool: 'Grep', pattern: 'TODO' }, 'Cherche', 'search'],
    [{ tool: 'Bash', command: 'mv brouillon.md archives/' }, 'Déplace', 'move'],
    [{ tool: 'Bash', command: 'cp a.txt b.txt' }, 'Copie', 'copy'],
    [{ tool: 'PowerShell', command: 'Remove-Item build -Recurse' }, 'Supprime', 'trash'],
    [{ tool: 'Bash', command: 'cd app && rm -rf dist' }, 'Supprime', 'trash'],
    [{ tool: 'Bash', command: 'npm install' }, 'Installe', 'install'],
    [{ tool: 'Bash', command: 'npm test' }, 'Teste', 'test'],
    [{ tool: 'Bash', command: 'git status' }, 'Lance', 'run'],
    [{ tool: 'WebFetch', url: 'https://example.com/doc' }, 'Navigue', 'browse'],
  ]
  const bubbles: string[] = []
  for (const [call, verb, pose] of cases) {
    const started = new Promise<void>(r => (reached = r))
    const pending = $.tool.call({ ...call, agentId: 'a1' } as never)
    await started
    // The first second, the words say the tool at once but the drawing stays as it was: a quick tool redraws nothing.
    const drawing = async () => {
      const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
      const source = String((await ui.findAll({ type: 'Svg' })).find(s => s.props.alt === 'GÉNÉRAL : Ranger le projet')?.props.source)
      await ui.unmount()
      return source
    }
    expect(await drawing()).toContain('id="think"')
    await clock.advance(1000)
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: verb })).toBeTruthy()
    const all = await ui.findAll({ type: 'Svg' })
    const at = all.findIndex(s => s.props.alt === 'GÉNÉRAL : Ranger le projet')
    expect(String(all[at]?.props.source)).toContain(`id="${pose}"`)
    await ui.unmount()
    // Its thought stays while it acts, one line of words under its card in the terminal: the panel does not jump at every action.
    const words = await $.ui.mount({ ...PANE, surface: 'terminal' })
    const thought = await words.find({ type: 'Text', text: /^💭 / })
    expect(thought).toBeTruthy()
    bubbles.push(String(thought?.text))
    await words.unmount()
    release()
    await pending
  }
  // One action a second: the bubble's words move on every 8 seconds at most, not at each action.
  expect(bubbles[1]).toBe(bubbles[0])
  expect(new Set(bubbles).size).toBeGreaterThan(1)
  expect(new Set(bubbles).size).toBeLessThan(cases.length / 3)
})

test('l’historique garde 30 sous-agents au plus, jamais aux dépens de ceux qui travaillent', async ($, on) => {
  const roster = Array.from({ length: 32 }, (_, i) => ({ id: `a${i}`, description: `Tâche ${i}`, type: 'Explore', status: 'running' }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('agent.list', () => ({ value: roster }))
  on('turn.start', (_: any, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  await $.turn.start({ text: 'go', turnId: 't' })
  for (const [i, a] of roster.entries()) {
    await $.turn.start({ text: 'x', turnId: `t${i}`, agentId: a.id })
    // The first one keeps working while the 31 others come and go.
    if (i > 0) await complete($, `t${i}`, a.id)
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // A string finds any text that holds it ('Tâche 1' would find 'Tâche 19'): whole words only here.
  expect(await ui.find({ type: 'Text', text: /^Tâche 0$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Tâche 1$/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /^Tâche 2$/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /^Tâche 3$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Tâche 31$/ })).toBeTruthy()
  await ui.unmount()
})

test('chaque agent dit de quoi il s’occupe, montre où il en est, et pense tout haut dans une bulle', async ($, on) => {
  engine(on)
  mock.clock(on)
  on('agent.spawn', (_: any, e: any) => ({ model: 'claude-haiku-5-5', agentId: 'a2' }))
  await $.session.start({ cwd: 'C:/projet', surface: 'desktop', isInteractive: true })
  // The prompt is noted at the spawn, under the description the roster gives later.
  await $.agent.spawn({
    tool_use_id: 'u1',
    prompt: 'Trace comment la connexion passe du formulaire à la session. Regarde surtout les cookies.',
    description: 'Find mock data',
    subagentType: 'Explore',
    provider: { plugin: 'engine', tier: 'core' },
  } as never)
  await $.turn.start({ text: 'go', turnId: 't2', agentId: 'a2' })
  await $.tool.call({ tool: 'Read', file_path: 'C:/projet/src/auth.ts', agentId: 'a2' })

  const art = async (ui: any) => {
    const all = await ui.findAll({ type: 'Svg' })
    const at = all.findIndex((s: any) => String(s.props.alt).startsWith('GÉNÉRAL'))
    return {
      sprite: String(all[at]?.props.source),
      // Its own bubble, beside its drawing: the next one in the panel (its parent's comes before it).
      bubble: all.slice(at + 1).find((s: any) => String(s.props.alt).startsWith('Pense')),
      gauges: all.filter((s: any) => String(s.props.alt).startsWith('progression')),
    }
  }

  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A compact card: its prompt is not repeated under its task, and the task holds on one line.
  expect(await ui.find({ type: 'Text', text: /Trace comment la connexion/ })).toBeFalsy()
  expect((await ui.find({ type: 'Text', text: 'Find mock data' }))?.props.wrap).toBe('truncate-end')
  // A desk of the grid: a drawing scaled to its cell, its thought in words, its progress gauge.
  let a = await art(ui)
  expect(a.bubble).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: '💭 J’analyse auth.ts' })).toBeTruthy()
  expect(a.gauges.length).toBeGreaterThan(0)
  expect(await ui.find({ type: 'Text', text: /^≈ \d+ %$/ })).toBeTruthy()
  const drawn = (await ui.findAll({ type: 'Svg' })).find((s: any) => String(s.props.alt).startsWith('GÉNÉRAL'))
  expect([drawn?.props.width, drawn?.props.height]).toEqual([undefined, undefined])
  // Out of the drawing: the drawing holds no text, only its room.
  expect(a.sprite).not.toContain('<text')
  expect(a.sprite).toContain('data-meteo=')
  // What it does, on the line under its task: back from reading, it thinks.
  expect(await ui.find({ type: 'Text', text: 'Réfléchit' })).toBeTruthy()
  await ui.unmount()

  // In words, the full card: its thought, and a guess of its progress said as one.
  ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '💭 J’analyse auth.ts' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^≈ \d+ %$/ })).toBeTruthy()
  await ui.unmount()

  // With its own list, the real count, the step under way and the next one, in the bubble too.
  await $.tool.call({
    tool: 'TodoWrite',
    agentId: 'a2',
    todos: [
      { content: 'Lire le formulaire', status: 'completed', activeForm: 'Lit le formulaire' },
      { content: 'Suivre les cookies', status: 'in_progress', activeForm: 'Suit les cookies' },
      { content: 'Écrire le résumé', status: 'pending', activeForm: 'Écrit le résumé' },
      { content: 'Relire', status: 'pending', activeForm: 'Relit' },
    ],
  })
  ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '25 %' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '1/4 tâches' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'En cours : Suit les cookies' })).toBeTruthy()
  await ui.unmount()

  await complete($, 't2', 'a2')
  ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '100 %' })).toBeTruthy()
  await ui.unmount()
  ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Finished while the other one it was launched with still works: it stays in its room, happy, with no bubble.
  a = await art(ui)
  expect(a.sprite).not.toContain('<text')
  expect(a.sprite).toContain('id="done"')
  expect(a.bubble).toBeFalsy()
  await ui.unmount()
})

test('les agents d’un workflow s’installent aussi : nom du workflow, libellé, phase, état, puis « Anciens sous-agents »', async ($, on) => {
  const opens: string[] = []
  engine(on, opens)
  // What a real run stores: the Workflow call's record in the transcript, then one journal line per agent once it started.
  const dir = 'C:/Users/x/.claude/projects/p/s/subagents/workflows/wf_cb37bdb6-973'
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'lance', toolUses: [] },
      {
        role: 'assistant',
        text: '',
        toolUses: [
          {
            tool_use_id: 'toolu_1',
            tool: 'Workflow',
            input: { script: 'export const meta = {}' },
            result: { status: 'async_launched', workflowName: 'relay-and-audio', runId: 'wf_cb37bdb6-973', transcriptDir: dir },
          },
        ],
      },
    ],
  }))
  let journal = '{"type":"launched"}\n'
  const read: string[] = []
  on('fs.read', (_: any, e: any) => {
    read.push(e.path)
    return { value: journal }
  })
  const ids: Record<string, string> = { 'relay:build': 'w1', 'audio:root-cause': 'w2', 'review:C:/x/Relay.java': 'w3' }
  on('agent.spawn', (_: any, e: any) => ({ model: 'claude-opus-5-5', agentId: ids[e.description] }))

  const spawn = (label: string, agentIndex: number) =>
    $.agent.spawn({
      tool_use_id: 'toolu_1',
      prompt: `Construis ${label}. Puis teste-le.`,
      description: label,
      subagentType: 'workflow-subagent',
      provider: { plugin: 'engine', tier: 'core' },
      workflow: { runId: 'wf_cb37bdb6-973', agentIndex },
    } as never)

  await $.turn.start({ text: 'lance le workflow', turnId: 't0' })
  await spawn('relay:build', 1)
  await spawn('audio:root-cause', 2)
  // Listed nowhere, they are on the panel all the same, which opened once, with the message.
  expect(opens).toEqual(['equipe'])

  // Their journal lines come just after they start: read at their next model call.
  journal +=
    '{"type":"started","key":"v2:1","agentId":"w2","label":"audio:root-cause","phase":"Build and investigate"}\n' +
    '{"type":"started","key":"v2:2","agentId":"w1","label":"relay:build","phase":"Build and investigate"}\n'
  await $.turn.start({ text: '', turnId: 't1', agentId: 'w1' })
  await step($, 't1', 'claude-opus-5-5', 'high', 'w1')
  await $.tool.call({ tool: 'Bash', command: 'npm test', agentId: 'w1' })
  await step($, 't1', 'claude-opus-5-5', 'high', 'w1')
  // The engine hands the path on with this machine's separators.
  expect(read.map(p => p.replace(/\\/g, '/'))).toContain(`${dir}/journal.jsonl`)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The label in words on one line, on every surface; its prompt is not shown.
    expect((await ui.find({ type: 'Text', text: 'relay · build' }))?.props.wrap).toBe('truncate-end')
    expect(await ui.find({ type: 'Text', text: 'audio · root-cause' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Construis/ })).toBeFalsy()
    if (surface === 'terminal') {
      // In words: the type alone before the model, then where it stands in the workflow, on one line too.
      expect((await ui.findAll({ type: 'Text', text: /^WORKFLOW$/ })).length).toBe(2)
      const where = await ui.findAll({ type: 'Text', text: 'Phase Build and investigate · relay-and-audio' })
      expect(where.length).toBe(2)
      expect(where[0]?.props.wrap).toBe('truncate-end')
      expect(await ui.find({ type: 'Text', text: /^Opus 5\.5$/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^1\/17 actions · / })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^≈ 6 %$/ })).toBeTruthy()
    }
    await ui.unmount()
  }

  // Done while the other one works, it keeps its desk, its workflow and its phase.
  await complete($, 't1', 'w1')
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Anciens sous-agents/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: 'Terminé' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '100 %' })).toBeTruthy()
  expect((await ui.findAll({ type: 'Text', text: /^WORKFLOW$/ })).length).toBe(2)
  expect((await ui.findAll({ type: 'Text', text: 'Phase Build and investigate · relay-and-audio' })).length).toBe(2)
  await ui.unmount()

  // One so quick it ends before its next model call still gets its phase, read at its end.
  await spawn('review:C:/x/Relay.java', 3)
  journal += '{"type":"started","key":"v2:3","agentId":"w3","label":"review:C:/x/Relay.java","phase":"Review relay"}\n'
  await complete($, 't3', 'w3')
  // The last one of them done, all three go down to the old ones together.
  await complete($, 't2', 'w2')
  const last = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await last.find({ type: 'Text', text: 'Anciens sous-agents (3)' })).toBeTruthy()
  expect(await last.find({ type: 'Text', text: 'Phase Review relay · relay-and-audio' })).toBeTruthy()
  // A path in a label keeps its drive's colon.
  expect(await last.find({ type: 'Text', text: 'review · C:/x/Relay.java' })).toBeTruthy()
  await last.unmount()
})

test('un agent de workflow déjà au travail quand le mod se charge rejoint le panneau à son premier appel', async ($, on) => {
  engine(on)
  const dir = 'C:/Users/x/.claude/projects/p/s/subagents/workflows/wf_cb37bdb6-973'
  let reads = 0
  on('session.messages', () => {
    reads++
    return {
      value: [
        {
          role: 'assistant',
          text: '',
          toolUses: [
            {
              tool_use_id: 'toolu_1',
              tool: 'Workflow',
              input: {},
              result: { status: 'async_launched', workflowName: 'relay-and-audio', runId: 'wf_cb37bdb6-973', transcriptDir: dir },
            },
          ],
        },
      ],
    }
  })
  // The run's real journal: the first agent is done, the second still at work.
  const journal = [
    '{"type":"launched"}',
    '{"type":"started","key":"v2:2c3c","agentId":"af7a6fb23b427767a","label":"audio:root-cause","phase":"Build and investigate"}',
    '{"type":"started","key":"v2:e27a","agentId":"ae4db4af682ecfcd5","label":"relay:build","phase":"Build and investigate"}',
    '{"type":"result","key":"v2:2c3c","agentId":"af7a6fb23b427767a","result":{"rootCause":"…"}}',
    '',
  ].join('\n')
  // Its own record: two calls of the tools the panel counts (the one under way included), one it does not count,
  // and a request it sent, which repeats an earlier call.
  const transcript = [
    '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{}}]}}',
    '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t2","name":"ToolSearch","input":{}}]}}',
    '{"type":"api-request-blob","body":{"messages":[{"content":[{"type":"tool_use","id":"t1","name":"Read","input":{}}]}]}}',
    '{"type":"assistant","message":{"content":[{"type":"tool_use","id":"t3","name":"Bash","input":{}}]}}',
    '',
  ].join('\n')
  on('fs.read', (_: any, e: any) => {
    const path = String(e.path).replace(/\\/g, '/')
    return { value: path === `${dir}/journal.jsonl` ? journal : path === `${dir}/agent-ae4db4af682ecfcd5.jsonl` ? transcript : '' }
  })
  const startedAt = Date.now() - 40 * 60_000
  on('fs.stat', () => ({ value: { kind: 'file', size: 228, mtimeMs: startedAt, isLink: false } }))

  await $.turn.start({ text: 'go', turnId: 't0' })
  // One of the engine's own forks acts too: in no journal, it stays out.
  await $.tool.call({ tool: 'Read', file_path: 'C:/x/notes.md', agentId: 'fork1' })
  await $.tool.call({ tool: 'Bash', command: 'npm test', agentId: 'ae4db4af682ecfcd5' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: 'relay · build' })).toBeTruthy()
    // The one that is done does not act any more: it is not brought back.
    expect(await ui.find({ type: 'Text', text: 'audio · root-cause' })).toBeFalsy()
    if (surface === 'terminal') {
      expect(await ui.find({ type: 'Text', text: /^WORKFLOW$/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: 'Phase Build and investigate · relay-and-audio' })).toBeTruthy()
      // Its actions and its time since it started, not since the mod saw it.
      expect(await ui.find({ type: 'Text', text: /^2\/18 actions · 40:0\d$/ })).toBeTruthy()
    }
    await ui.unmount()
  }
  // The session's Workflow calls are read once, for both agents it did not know.
  expect(reads).toBe(1)
})

test('à Paris la nuit tombe plus tard en été : coucher vers 22 h en juin, vers 17 h en décembre', async () => {
  const near = (t: number, utc: number) => expect(Math.abs(t - utc)).toBeLessThan(3 * 60_000)
  near(sunTimes(Date.UTC(2026, 5, 21, 12), 90.833).set, Date.UTC(2026, 5, 21, 19, 57))
  near(sunTimes(Date.UTC(2026, 11, 21, 12), 90.833).set, Date.UTC(2026, 11, 21, 15, 55))
  // 21 juin, à l'heure d'été (UTC+2) : plein jour à 21 h, coucher à 21 h 30, heure bleue à 22 h 30, nuit à 23 h.
  expect(phaseAt(Date.UTC(2026, 5, 21, 19, 0))).toBe('jour')
  expect(phaseAt(Date.UTC(2026, 5, 21, 19, 30))).toBe('coucher')
  expect(phaseAt(Date.UTC(2026, 5, 21, 20, 30))).toBe('bleue')
  expect(phaseAt(Date.UTC(2026, 5, 21, 21, 0))).toBe('nuit')
  // 21 décembre (UTC+1) : nuit dès 17 h 35, encore nuit à 7 h, lever vers 8 h 40.
  expect(phaseAt(Date.UTC(2026, 11, 21, 17, 0))).toBe('nuit')
  expect(phaseAt(Date.UTC(2026, 11, 21, 6, 0))).toBe('nuit')
  expect(phaseAt(Date.UTC(2026, 11, 21, 7, 50))).toBe('lever')
  // Open-Meteo's codes, as the window shows them.
  expect([0, 2, 45, 61, 80, 71, 86, 95].map(c => weatherOf(c))).toEqual(['clair', 'nuages', 'brouillard', 'pluie', 'pluie', 'neige', 'neige', 'orage'])
  expect(weatherOf(undefined)).toBe('clair')
})

test('la fenêtre suit l’heure à Paris et la météo, sans un mot dessus, et la météo n’est demandée qu’une fois par demi-heure', async ($, on) => {
  engine(on)
  mock.store(on)
  // 17 novembre 2026, 13 h à Paris (12 h UTC) : plein jour, sous la pluie.
  let now = Date.UTC(2026, 10, 17, 12, 0)
  const clock = mock.clock(on, { now })
  const go = async (ms: number) => {
    now += ms
    await clock.advance(ms)
  }
  let code = 61
  const asked: string[] = []
  on('http.fetch', (_: any, e: any) => {
    // The place is not found (offline): Paris stands.
    if (e.url.includes('ipwho.is')) return { value: { status: 503, ok: false, headers: {}, text: '' } }
    asked.push(e.url)
    return { value: { status: 200, ok: true, headers: {}, text: JSON.stringify({ current: { weather_code: code } }) } }
  })
  const lead = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const source = String((await ui.findAll({ type: 'Svg' }))[0]?.props.source)
    const words = await ui.find({ type: 'Text', text: /pluie|neige|orage|nuage|brouillard|météo|soleil/i })
    await ui.unmount()
    return { source, words }
  }
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await go(10)
  let l = await lead()
  expect(l.source).toContain('data-moment="jour" data-meteo="pluie"')
  // The lamp is on under the rain, its light on Claude.
  expect(l.source).toContain('opacity="0.12"')
  expect(l.words).toBeFalsy()
  expect(asked.length).toBe(1)
  expect(asked[0]).toContain('https://api.open-meteo.com/v1/forecast?latitude=48.86&longitude=2.35')
  // Twenty minutes on, the weather is not asked again.
  code = 0
  await go(20 * 60_000)
  expect(asked.length).toBe(1)
  // 17 h 20, past the sunset at 17 h 09: the blue hour, and the sky has cleared.
  await go(Date.UTC(2026, 10, 17, 16, 20) - now)
  l = await lead()
  expect(l.source).toContain('data-moment="bleue" data-meteo="clair"')
  expect(asked.length).toBeGreaterThan(1)
  // 22 h: night, still not a word about it.
  await go(Date.UTC(2026, 10, 17, 21, 0) - now)
  l = await lead()
  expect(l.source).toContain('data-moment="nuit" data-meteo="clair"')
  expect(l.words).toBeFalsy()
})

test('la fenêtre suit la ville trouvée par l’adresse IP, demandée une fois par jour', async ($, on) => {
  engine(on)
  mock.store(on)
  // 17 novembre 2026, 12 h UTC : jour à Paris, 21 h à Tokyo.
  let now = Date.UTC(2026, 10, 17, 12, 0)
  const clock = mock.clock(on, { now })
  const asked: string[] = []
  on('http.fetch', (_: any, e: any) => {
    asked.push(e.url)
    const text = e.url.includes('ipwho.is')
      ? JSON.stringify({ success: true, latitude: 35.68, longitude: 139.69 })
      : JSON.stringify({ current: { weather_code: 0 } })
    return { value: { status: 200, ok: true, headers: {}, text } }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  now += 10
  await clock.advance(10)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(String((await ui.findAll({ type: 'Svg' }))[0]?.props.source)).toContain('data-moment="nuit"')
  await ui.unmount()
  expect(asked.some(u => u.includes('latitude=35.68&longitude=139.69'))).toBe(true)
  // Two hours on, the place is not asked again.
  await clock.advance(2 * 3_600_000)
  expect(asked.filter(u => u.includes('ipwho.is')).length).toBe(1)
})

test('la bulle de Claude dit ce qu’il fait avec ses mots et son étape, jamais la demande recopiée', async ($, on) => {
  engine(on)
  await $.turn.start({ text: 'Tu peuxd reprendre la carte', turnId: 't0' })
  const bubbleOf = async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const svgs = await ui.findAll({ type: 'Svg' })
    const alt = String(svgs.find((s: any) => String(s.props.alt).startsWith('Pense'))?.props.alt)
    await ui.unmount()
    return alt
  }
  // Before anything: no quote of the message, typos and all.
  expect(await bubbleOf()).toContain('Je lis ta demande')
  expect(await bubbleOf()).not.toContain('peuxd')

  reply.answer = 'Je cherche **la jauge** dans l’API des mods, puis je code. Ensuite les tests.'
  reply.toolUses = [
    {
      name: 'mcp__ccd_turn__update_plan',
      input: {
        items: [
          { content: 'Lire le code', status: 'completed' },
          { content: 'Coder la bulle', status: 'in_progress' },
          { content: 'Coder la jauge', status: 'pending' },
          { content: 'Tester', status: 'pending' },
          { content: 'Notes', status: 'pending' },
        ],
      },
    },
  ]
  await step($, 't0', 'claude-opus-5-5', 'high')
  let alt = await bubbleOf()
  expect(alt).toContain('Je cherche la jauge dans l’API des mods, puis je code ·')
  expect(alt).toContain('Étape 2/5 : Coder la bulle')
  expect(alt).toContain('Puis : Coder la jauge')

  // A step that only advances the list moves the bubble on, and keeps what Claude last said.
  reply.answer = ''
  reply.toolUses = [{ name: 'mcp__ccd_turn__update_plan', input: { advance: true } }]
  await step($, 't0', 'claude-opus-5-5', 'high')
  alt = await bubbleOf()
  expect(alt).toContain('Je cherche la jauge')
  expect(alt).toContain('Étape 3/5 : Coder la jauge')
  reply.toolUses = []

  // At rest, the bubble's room stays, empty and of the same size: the card does not shrink and push the panel up.
  await complete($, 't0')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const svgs = await ui.findAll({ type: 'Svg' })
  const empty = svgs.find((s: any) => s.props.alt === 'Bulle vide')
  const full = say(['Je lis ta demande'])
  expect([empty?.props.width, empty?.props.height]).toEqual([full.width, full.height])
  expect(svgs.some((s: any) => String(s.props.alt).startsWith('Pense'))).toBe(false)
  await ui.unmount()

  // A new message starts over: no old sentence, no old list.
  await $.turn.start({ text: 'autre chose', turnId: 't1' })
  alt = await bubbleOf()
  expect(alt).toContain('Je lis ta demande')
  expect(alt).not.toContain('Étape')
})

test('la carte de Claude montre son contexte en jauge, en part de la fenêtre du modèle', async ($, on) => {
  engine(on)
  let tokens = 312_800
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 1_000_000, percent: Math.round(tokens / 10_000) }, rateLimits: [] } }))
  await $.turn.start({ text: 'go', turnId: 't0' })
  await step($, 't0', 'claude-opus-5-5', 'high')
  let ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Contexte' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '31 %' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '312,8k sur 1M' })).toBeTruthy()
  const svgs = await ui.findAll({ type: 'Svg' })
  const g = svgs.find((s: any) => String(s.props.alt).startsWith('contexte'))
  expect(String(g?.props.source)).toContain('width="31%"')
  expect(String(g?.props.source)).toContain('#3fb950')
  await ui.unmount()

  // Past 70 %: orange, and a word about /compact.
  tokens = 750_000
  await step($, 't0', 'claude-opus-5-5', 'high')
  ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '75 %' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: '750k sur 1M · pense à /compact' })).toBeTruthy()
  await ui.unmount()
})

test('avec Claude réglé en anglais, tout le panneau est en anglais', async ($, on) => {
  // Claude's language setting, read at the session's start.
  let language = 'English'
  on('settings.read', () => ({ value: { language } }))
  try {
    const titles: string[] = []
    const commands: string[] = []
    engine(on, [], titles, commands)
    let tokens = 312_800
    on('session.usage', () => ({ value: { startedAt: 0, context: { tokens, window: 1_000_000, percent: Math.round(tokens / 10_000) }, rateLimits: [] } }))
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    expect(titles).toEqual(['Teamwork'])
    // In English the command is /team, and it opens the panel.
    expect(commands).toEqual(['team'])
    expect((await $.command.run({ command: 'team', args: '' })).text).toBe('Teamwork panel opened.')
    await $.turn.start({ text: 'refactor', turnId: 't0' })
    await step($, 't0', 'claude-opus-5-5', 'max')
    await $.turn.start({ text: 'explore', turnId: 't1', agentId: 'a1' })
    await step($, 't1', 'claude-haiku-5-5', 'high', 'a1')
    await $.tool.call({ tool: 'Read', file_path: 'C:/projet/src/auth.ts', agentId: 'a1' })
    await $.turn.start({ text: 'mocks', turnId: 't2', agentId: 'a2' })

    let ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    expect(await ui.find({ type: 'Text', text: /^Waits$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: / 2 subagents$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^Thinks$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^EXPLORE$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^GENERAL$/ })).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: /^High$/ }))?.props.color).toBe('#F0842C')
    expect(await ui.find({ type: 'Text', text: '💭 Going over auth.ts' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^1\/17 actions · \d+:\d\d$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^0 actions · \d+:\d\d$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^≈ 6%$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Context' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: '31%' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: '312.8k of 1M' })).toBeTruthy()
    // Not a French word left.
    expect(await ui.find({ type: 'Text', text: /sous-agent|Réfléchit|Attend|Élevé|GÉNÉRAL|Contexte| sur |J’/ })).toBeFalsy()
    await ui.unmount()

    ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    const alts = (await ui.findAll({ type: 'Svg' })).map((s: any) => String(s.props.alt))
    expect(alts).toContain('Claude, the team lead')
    expect(alts).toContain('EXPLORE: Map the auth flow')
    expect(alts).toContain('Thinks: Reading your request')
    expect(alts.some(a => a.startsWith('progress: ≈ 6% (estimate)'))).toBe(true)
    await ui.unmount()

    // Past 70 %: a word about /compact; once done, the subagents say so, then go down to the past ones.
    tokens = 750_000
    await step($, 't0', 'claude-opus-5-5', 'max')
    await complete($, 't1', 'a1')
    await complete($, 't2', 'a2')
    ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: '750k of 1M · time to /compact' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Past subagents (2)' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: '💭 I’m done' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^Done$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: '100%' })).toBeTruthy()
    await ui.unmount()
  } finally {
    // Back to French for the tests after this one.
    language = 'français'
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  }
})

test('la langue : celle réglée pour Claude, français pour tout français, anglais pour toute autre, sinon celle du PC', () => {
  expect(['français', 'French', 'fr-FR', 'English', 'japanese'].map(languageOf)).toEqual(['fr', 'fr', 'fr', 'en', 'en'])
  expect(languageOf(undefined)).toBe(languageOf(''))
})

test('une phrase longue rapetisse dans la bulle au lieu d’être coupée, et la bulle garde sa taille', () => {
  const sizeOf = (source: string) => [...source.matchAll(/font-size="([\d.]+)"/g)].map(m => Number(m[1]))
  const lines = (source: string) => [...source.matchAll(/>([^<>]+)<\/text>/g)].map(m => m[1]!)
  const short = say(['Je lis ta demande'])
  expect(sizeOf(short.source)).toEqual([12.5])
  const phrase = 'Je cherche dans l’API des mods comment lire la taille de la fenêtre de contexte'
  const long = say([phrase])
  expect(Math.max(...sizeOf(long.source))).toBeLessThan(13)
  expect(lines(long.source).join(' ')).toBe(phrase)
  expect(long.source).not.toContain('…')
  // Same size whatever it says, so the panel never jumps.
  expect([long.width, long.height]).toEqual([short.width, short.height])
  // Past what even the smallest letters hold, it ends in …
  expect(say(['mot '.repeat(60)]).source).toContain('…')
})
