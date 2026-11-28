// Every word the panel shows, in French and in English. The verbs' keys stay the French ones: they are what the crew stores.
const fr = {
  title: "Travail d'équipe",
  // The slash command's name, without the slash.
  slash: 'equipe',
  command: "Ouvre le panneau Travail d'équipe : Claude et ses sous-agents, chacun à son bureau",
  opened: (title: string) => `Panneau ${title} ouvert.`,
  notOpened: (title: string, why: string) => `Le panneau ${title} n'a pas pu s'afficher : ${why}`,
  colon: ' : ',
  decimal: ',',
  verbs: {} as Record<string, string>,
  // What it thinks over after each kind of action, in a few words: only what it really just did.
  after: {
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
  } as Record<string, (d: string) => string>,
  brief: 'Je lis ma consigne',
  request: 'Je lis ta demande',
  step: (n: number, total: number, s: string) => `Étape ${n}/${total} : ${s}`,
  then: (s: string) => `Puis : ${s}`,
  subagents: (n: number) => `${n} sous-agent${n > 1 ? 's' : ''}`,
  background: (s: string) => `${s} en arrière-plan`,
  types: { 'general-purpose': 'GÉNÉRAL', Explore: 'EXPLORE', Plan: 'PLAN', 'claude-code-guide': 'GUIDE', fork: 'COPIE', workflow: 'WORKFLOW' } as Record<string, string>,
  efforts: { low: 'Bas', medium: 'Moyen', high: 'Élevé', xhigh: 'Extra', max: 'Max' } as Record<string, string>,
  actions: (n: number, total?: number) => `${total === undefined ? n : `${n}/${total}`} action${(total ?? n) > 1 ? 's' : ''}`,
  percent: (n: number) => `${n} %`,
  progressAlt: (pct: number, label: string, isList: boolean, isDone: boolean) =>
    isList ? `progression : ${pct} % des tâches faites` : `progression : ${label}${isDone ? '' : ' (estimation)'}`,
  tasks: (done: number, total: number) => `${done}/${total} tâches`,
  now: (s: string) => `En cours : ${s}`,
  phase: (p: string) => `Phase ${p}`,
  done: '💭 J’ai fini',
  stopped: '💭 Je me suis arrêté',
  thinks: (s: string) => `Pense : ${s}`,
  emptyBubble: 'Bulle vide',
  lead: 'Claude, le chef d’équipe',
  context: 'Contexte',
  contextShort: (n: string) => `contexte ${n}`,
  contextAlt: (pct: number) => `contexte : ${pct} % de la fenêtre`,
  contextOf: (n: string, window: string) => `${n} sur ${window}`,
  compact: ' · pense à /compact',
  past: (n: number) => `Anciens sous-agents (${n})`,
}

const en: typeof fr = {
  title: 'Teamwork',
  slash: 'team',
  command:'Opens the Teamwork panel: Claude and its subagents, each at their desk',
  opened: title => `${title} panel opened.`,
  notOpened: (title, why) => `The ${title} panel could not be shown: ${why}`,
  colon: ': ',
  decimal: '.',
  verbs: {
    Lit: 'Reads',
    Cherche: 'Searches',
    Code: 'Codes',
    Écrit: 'Writes',
    Lance: 'Runs',
    Teste: 'Tests',
    Installe: 'Installs',
    Déplace: 'Moves',
    Copie: 'Copies',
    Supprime: 'Deletes',
    Navigue: 'Browses',
    Utilise: 'Uses',
    Réfléchit: 'Thinks',
    Attend: 'Waits',
    Terminé: 'Done',
    Arrêté: 'Stopped',
    Échec: 'Failed',
    'Au repos': 'Resting',
  },
  after: {
    Lit: d => `Going over ${d}`,
    Cherche: () => 'Sorting the results',
    Code: d => `Checking ${d}`,
    Écrit: d => `Reading over ${d}`,
    Lance: () => 'Reading the output',
    Teste: () => 'Reading the tests',
    Installe: () => 'Installed, moving on',
    Déplace: () => 'Checking the move',
    Copie: () => 'Checking the copy',
    Supprime: () => 'Checking it is gone',
    Navigue: d => `Reading ${d}`,
    Utilise: () => 'Reading what came back',
  },
  brief: 'Reading my brief',
  request: 'Reading your request',
  step: (n, total, s) => `Step ${n}/${total}: ${s}`,
  then: s => `Then: ${s}`,
  subagents: n => `${n} subagent${n === 1 ? '' : 's'}`,
  background: s => `${s} in the background`,
  types: { 'general-purpose': 'GENERAL', Explore: 'EXPLORE', Plan: 'PLAN', 'claude-code-guide': 'GUIDE', fork: 'FORK', workflow: 'WORKFLOW' },
  efforts: { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max' },
  actions: (n, total) => `${total === undefined ? n : `${n}/${total}`} action${(total ?? n) === 1 ? '' : 's'}`,
  percent: n => `${n}%`,
  progressAlt: (pct, label, isList, isDone) =>
    isList ? `progress: ${pct}% of the tasks done` : `progress: ${label}${isDone ? '' : ' (estimate)'}`,
  tasks: (done, total) => `${done}/${total} tasks`,
  now: s => `Now: ${s}`,
  phase: p => `Phase ${p}`,
  done: '💭 I’m done',
  stopped: '💭 I stopped',
  thinks: s => `Thinks: ${s}`,
  emptyBubble: 'Empty bubble',
  lead: 'Claude, the team lead',
  context: 'Context',
  contextShort: n => `context ${n}`,
  contextAlt: pct => `context: ${pct}% of the window`,
  contextOf: (n, window) => `${n} of ${window}`,
  compact: ' · time to /compact',
  past: n => `Past subagents (${n})`,
}

const WORDS = { fr, en }
export type Lang = keyof typeof WORDS
// The PC's language as the runtime reports it (fr-FR on a French Windows): French for any French, English otherwise.
const ofPC = (): Lang => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('fr') ? 'fr' : 'en'
  } catch {
    return 'en'
  }
}
// Claude's own language setting ("language" in settings.json, the language it answers in) wins when set: French for any
// French, English for any other; else the PC's.
export const languageOf = (setting: unknown): Lang =>
  typeof setting === 'string' && setting.trim() ? (/^\s*fr/i.test(setting) ? 'fr' : 'en') : ofPC()
// Set again at each session start, from the settings.
export const LANGUAGE: { current: Lang } = { current: ofPC() }
// The words of the language in use.
export const words = () => WORDS[LANGUAGE.current]
