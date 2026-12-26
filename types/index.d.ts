export type JobState = 'running' | 'done' | 'failed' | 'lost'

export type Provider = 'codex' | 'gemini' | 'claude'

export type Job = {
  id: string
  /** The Claude Code chat that started it; empty for the app's own runs and older ones. */
  chat: string
  /** Who ran it: Codex (pyr.sh) or Gemini (agy.sh). Runs from 0.1.0 have no provider and are Codex. */
  provider: Provider
  /** Who started it: Claude (through the skill or the console in Claude) or the Bridge app. */
  origin: 'claude' | 'app'
  model: string
  effort: string
  /** The Codex account (sign-in) it ran on: a ~/.codex-<name> folder's name, or the main sign-in's plan; empty for older runs and Gemini. */
  account: string
  title: string
  workdir: string
  state: JobState
  exit: number | null
  /** Seconds the job ran, or has been running. */
  seconds: number
  /** Seconds since it ended; null while running. */
  endedAgo: number | null
}

export type ConsoleMode = 'read-only' | 'workspace-write'

/** One line of the console's transcript. */
export type Entry =
  | { id: number; kind: 'you'; provider: Provider; text: string }
  | { id: number; kind: 'reply'; provider: Provider; label: string; text: string; isFailed: boolean }
  | { id: number; kind: 'note'; text: string }

/** One entry of the shared log, as the Project tab lists it. */
export type LogItem = { date: string; who: string; meta: string; text: string }

export type ConsoleTab = 'chat' | 'runs' | 'project'

export type ConsoleState = {
  tab: ConsoleTab
  provider: Provider
  codexModel: string
  mode: ConsoleMode
  /** The conversation each provider continues; null starts a new one. */
  sessions: Record<Provider, string | null>
  entries: Entry[]
  /** Epoch seconds the running prompt started, or null when idle. */
  runningSince: number | null
  /** Bumped on each send, so the input field is drawn fresh and empty. */
  sends: number
  /** The shared project's goal (.bridge/project.md in the working folder), or null when there is none. */
  project: string | null
  /** The Decisions bullets of project.md. */
  decisions: string[]
  /** The newest log.md entries, newest first. */
  log: LogItem[]
}

/** A tab on the Bridge pane: a workflow, and how it stands. */
export type SidebarTab = { flow: string; title: string; mark: 'waiting' | 'paused' | 'working' | 'done' | 'fell'; active: boolean }

/** What each of the three does in the painted pane. */
export type HouseLoop = 'work' | 'wait' | 'rest' | 'done' | 'failed' | 'paused'
/** A step that runs: whose it is, how long it has, how far it is, and the newest thing done in it. */
export type HouseWork = { who: 'you' | 'claude' | 'gemini' | 'codex'; title: string; since: string; meter: string; now: string }
/** A floor that stands. `who`: 'you', 'claude', 'gpt', 'gemini', or several ('claude+gpt'); `art`: its picture. */
export type HouseFloor = { id: string; who: string; art: string; title: string; time: string; lines: string[] }
/** A line of a review: a heading, a point and who proposed it, a choice under its letter, or plain words. */
export type HousePoint = { kind: 'head' | 'point' | 'choice' | 'line'; mark: string; text: string; who: ('claude' | 'gemini' | 'codex')[] }
/** The painted pane's model (core/pane-house.ts makes it, core/pane-scene.ts draws it). */
export type HouseModel = {
  flow: string | null
  title: string
  state: 'idle' | 'work' | 'wait' | 'paused' | 'failed' | 'done'
  /** It is over because its last work failed: no flag, and nobody cheers. */
  fell?: boolean
  /** The step now and how many there are. */
  count: [number, number] | null
  work: HouseWork[]
  ask: { id: string; title: string; noAuto: boolean; paused: boolean; summary: string; points: HousePoint[]; left: string } | null
  /** What came out of it, or what went wrong. */
  words: string
  /** How large it became and how long it took; with none running, the last one. */
  foot: string
  floors: HouseFloor[]
  /** The floor in the making; `part` in twelfths, so a second more changes nothing. */
  site: { who: string; art: string; part: number } | null
  girls: { who: 'claude' | 'gpt' | 'gemini'; loop: HouseLoop; up: boolean }[]
}

/** What has just happened in the painted pane, each of it shown once as it comes: the floor laid and how
 * far it stood till then; how far the new one stood as it came; who went up onto the roof (`up`), took
 * over there as a floor was laid (`in`), stayed on it (`with`) or came down, and to do what; whether the
 * board says another thing. */
export type HouseNews = {
  laid: { id: string; part: number } | null
  site: number | null
  moved: { who: 'claude' | 'gpt' | 'gemini'; loop: HouseLoop; way: 'up' | 'in' | 'with' | 'down' }[]
  turned: boolean
  /** The floor has been laid before the person's eyes: the building stands, though its picture changes. */
  stands?: boolean
}

/** What the person has opened in the painted pane: a floor's story, all floors, all of a review. */
export type SidebarOpen = { floor: string | null; floors: boolean; lines: boolean }

/** The Bridge pane: its picture of the workflow, and what its controls act on. */
export type SidebarState = {
  /** The app's look, which the pane is drawn in. */
  look: 'cli' | 'drawn' | 'house'
  /** On white, for Claude Code in its light theme: the terminal look, or the painted one by day (older builds stored none). */
  white?: boolean
  /** The painted look: what it shows, under which sky, what has just happened, what is open, and whether it must keep still. */
  house?: HouseModel | null
  sky?: 'dawn' | 'day' | 'dusk' | 'night'
  news?: HouseNews
  open?: SidebarOpen
  still?: boolean
  /** The picture (an SVG document), what it says in words, and its height. In the painted look it is
   * the drawn one, for a seat that cannot lay pictures over one another. */
  svg: string
  alt: string
  height: number
  /** The flow shown, or null with none. */
  flow: string | null
  live: boolean
  finished: boolean
  /** Over because its last work failed. */
  fell?: boolean
  paused: boolean
  /** The review waiting for an answer. */
  gate: { id: string; title: string; noAuto: boolean } | null
  /** Who leads it, and whether that is the Claude of this chat: only then does a word in the chat reach it. */
  lead?: { who: 'claude' | 'codex' | 'gemini'; here: boolean }
  /** Claude's own state, from this session's hooks. */
  claude: { busy: boolean; detail: string } | null
  /** Notes for the one that leads, not yet read, and when the last one was read (epoch seconds). */
  notes: { waiting: number; readAt: number | null }
  /** What the last button or note did. */
  notice: string | null
  /** Bumped on each send, so the input is drawn fresh and empty. */
  sends: number
  /** The pane was opened this session (so a reload does not open it again). */
  opened: boolean
  /** The workflows to switch between, when more than one runs (any folder or chat). */
  tabs?: SidebarTab[]
  /** The tab the person picked; null: the one this chat uses, or the folder's newest. */
  pick?: string | null
  /** The workflow this chat last ran, from its own flow.sh commands. */
  chat?: string | null
}

/** What was sent to Codex and what came back, for an expanded task. */
export type JobDetail = { brief: string; reply: string }

declare module 'claude-code' {
  interface PluginState {
    'codex-bridge': {
      jobs: Job[]
      hiddenIds: string[]
      expandedIds: string[]
      details: Record<string, JobDetail>
      isCardOpen: boolean
      /** The name of the shared project's current step in the session's folder, for the band. */
      stage: string | null
      /** Effort picked on the card per provider; null = the script's default. */
      efforts: Record<Provider, string | null>
      /** The console pane: who answers, settings, conversations and transcript. */
      console: Shaped<ConsoleState>
      /** The Bridge pane. */
      sidebar: Shaped<SidebarState>
    }
  }
}
