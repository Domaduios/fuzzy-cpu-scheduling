// NEXUS-7 shared types (type-only module).

export type NexusMood =
  | 'idle' | 'greeting' | 'excited' | 'processing' | 'success' | 'error' | 'attention'
  | 'thinking' | 'listening' | 'speaking' | 'waiting' | 'happy' | 'curious' | 'confused' | 'warning' | 'celebrating'

export type LanguagePref = 'auto' | 'en' | 'ar' | 'ar-eg'
export type Lang = 'en' | 'ar'
export type Detail = 'short' | 'detailed'
/** real = server-side LLM answered; local = rule-based local assistant (NOT an LLM); unavailable = real AI requested but cannot be used */
export type AIMode = 'real' | 'local' | 'unavailable'

export interface NexusSettings {
  enabled: boolean
  aiEnabled: boolean          // user explicitly allows sending messages + page context to the server-side AI provider
  proactiveEnabled: boolean
  playfulness: number         // 0-100
  soundEnabled: boolean
  voiceEnabled: boolean
  volume: number              // 0-1
  language: LanguagePref
  detail: Detail
  memoryEnabled: boolean      // persist conversation in this browser
}

export interface ChatMsg {
  id: number
  role: 'user' | 'assistant'
  content: string
  ts: number
  source?: 'ai' | 'local'
  note?: string
}

export type Param = string | number | boolean

export interface PageState { page: string; title: string; params: Record<string, Param> }

export interface RunResult {
  id: number
  ts: number
  algo: string
  config: Record<string, Param>
  avgWait: number
  avgTurnaround?: number
  fitness?: number
  makespan?: number
  order?: string[]
  runtimeMs?: number
  baselines?: { fcfs?: number; priority?: number; fuzzy?: number }
}

export interface NexusEvent { ts: number; type: 'param_change' | 'run_start' | 'run_success' | 'run_error' | 'navigate'; page: string; detail?: string }
export interface NexusError { ts: number; page: string; message: string }
export interface SavedRunSummary { id: number; algo: string; avgWait: number; fitness?: number; config?: Record<string, Param> }

export interface Snapshot {
  route: string
  page: string
  pageTitle: string
  params: Record<string, Param>
  timeOnPageSec: number
  idleSec: number
  sessionMin: number
  interactionsOnPage: number
  running: boolean
  demoMode: boolean | null
  counts: { paramChanges60s: number; runStarts240s: number; errors180s: number }
  events: NexusEvent[]
  results: RunResult[]
  errors: NexusError[]
  savedRuns?: SavedRunSummary[]
  recentAssistantMessages: string[]
}

export type SignalType = 'idle' | 'learning' | 'result' | 'errors' | 'param_churn' | 'unusual_params' | 'long_session'
export interface Signal { type: SignalType; facts: Record<string, unknown> }

export interface ProactiveReply { speak: boolean; text: string; mood: NexusMood; source: 'ai' | 'local' }

export interface ServerStatus { reachable: boolean; configured: boolean; provider: string | null; model: string | null }

export interface Decision {
  ts: number
  signals: SignalType[]
  outcome: 'blocked' | 'silent' | 'spoke' | 'ask_failed'
  reason: string
  source?: 'ai' | 'local'
}
