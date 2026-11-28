export type Activity = { verb: string; detail?: string }

// What every loop shows, the main one's and each subagent's.
export type Loop = {
  model?: string
  effort?: string
  activity: Activity
  actions: number
  // Tokens of its own conversation at its last model call: what it holds in mind.
  context: number
  // Its last actions, the latest first: what it thinks over between two of them. Taken at most every few seconds (recentAt).
  recent?: Activity[]
  recentAt?: number
  // What its drawing shows of the tool at work: the thinking scene until the tool has run a second, then the tool's own.
  scene?: Activity
  // The first sentence of its last text: what it says it is doing, in its own words. Cleared at each new message.
  said?: string
  // Its own task list, when it keeps one: how much of it is checked off.
  todo?: { done: number; total: number; current?: string; next?: string }
}

export type Member = Loop & {
  id: string
  parentId?: string
  type: string
  name?: string
  task: string
  // The start of the prompt it was given: what it takes care of, in a sentence or two.
  brief?: string
  // A workflow's agent: its run, then the workflow's name and the phase the script put it in, read from the run's records.
  flow?: { run: string; name?: string; phase?: string }
  status: 'running' | 'done' | 'failed'
  startedAt: number
  endedAt?: number
  // The message it was launched in (Crew.turns then): finished, it leaves three messages later.
  turn?: number
}

// plan: the app's task list (update_plan), kept whole so its 'advance' can be followed.
// window: the model's context window, in tokens, for the gauge.
export type Lead = Loop & { isWorking: boolean; plan?: PlanItem[]; window?: number }
export type PlanItem = { content: string; status: string }

// turns: the person's messages counted so far in the session.
export type Crew = { lead: Lead; members: Member[]; turns?: number }

declare module 'claude-code' {
  interface PluginState {
    'equipe-agents': { crew: Shaped<Crew> }
  }
}
