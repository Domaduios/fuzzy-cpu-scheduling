// NexusContext: collects ONLY the signals needed for assistance (route, algorithm params, results, errors, timing).
import type { NexusError, NexusEvent, Param, PageState, RunResult, Snapshot } from './types.ts'

const SENSITIVE = /pass|token|secret|key|auth|cookie|credential/i

export function routeToPage(route: string): { page: string; title: string } {
  const r = route.split('?')[0]
  if (r === '/') return { page: 'home', title: 'Overview' }
  const seg = r.split('/')[1]
  const map: Record<string, string> = {
    processes: 'Processes', fuzzy: 'Fuzzy Mamdani Lab', run: 'Run Simulation', results: 'Results & Gantt', compare: 'Baseline Comparison',
    ga: 'Genetic Algorithm Lab', pso: 'PSO Lab', aco: 'ACO Lab', 'opt-compare': 'GA vs PSO vs ACO', ann: 'ANN Lab', learn: 'Learn Fuzzy Logic', history: 'History & Reports',
  }
  return { page: seg || 'home', title: map[seg] ?? seg }
}

function sanitize(params: Record<string, Param>): Record<string, Param> {
  const out: Record<string, Param> = {}
  for (const [k, v] of Object.entries(params)) {
    if (SENSITIVE.test(k)) continue
    if (typeof v === 'string') out[k] = v.slice(0, 80)
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v
  }
  return out
}

export class NexusContextStore {
  route = '/'
  page: PageState | null = null
  running = false
  demoMode: boolean | null = null
  interactionsOnPage = 0
  lastTypingAt = 0
  private enteredAt: number
  private lastActivityAt: number
  private readonly sessionStart: number
  private events: NexusEvent[] = []
  private results: RunResult[] = []
  private errors: NexusError[] = []
  private seq = 0
  private assistantMsgs: string[] = []
  private readonly clock: () => number

  constructor(clock: () => number = () => Date.now()) {
    this.clock = clock
    this.enteredAt = this.lastActivityAt = this.sessionStart = clock()
  }

  setRoute(route: string): void {
    if (route === this.route) return
    this.route = route
    this.page = null
    this.interactionsOnPage = 0
    this.enteredAt = this.clock()
    this.touch()
    this.push({ type: 'navigate', page: routeToPage(route).page, detail: route })
  }

  /** Called by pages with their current algorithm parameters; diffs against the previous call to detect parameter changes. */
  setPage(p: PageState): void {
    const next: PageState = { page: p.page, title: p.title, params: sanitize(p.params) }
    const prev = this.page
    if (prev && prev.page === next.page) {
      for (const [k, v] of Object.entries(next.params)) {
        if (prev.params[k] !== undefined && prev.params[k] !== v) {
          this.push({ type: 'param_change', page: next.page, detail: `${k}:${prev.params[k]}->${v}` })
          this.interactionsOnPage++
          this.touch()
        }
      }
    }
    this.page = next
  }

  touch(): void { this.lastActivityAt = this.clock() }
  markTyping(): void { this.lastTypingAt = this.clock(); this.touch() }
  noteInteraction(): void { this.interactionsOnPage++; this.touch() }

  recordRunStart(algo: string): void {
    this.running = true
    this.push({ type: 'run_start', page: this.pageId(), detail: algo })
    this.touch()
  }

  recordResult(r: Omit<RunResult, 'id' | 'ts'>): RunResult {
    this.running = false
    const full: RunResult = { ...r, config: sanitize(r.config), id: ++this.seq, ts: this.clock() }
    this.results.push(full)
    if (this.results.length > 20) this.results.shift()
    this.push({ type: 'run_success', page: this.pageId(), detail: `${r.algo} avgWait=${r.avgWait}` })
    this.touch()
    return full
  }

  recordError(message: string): void {
    this.running = false
    this.errors.push({ ts: this.clock(), page: this.pageId(), message: message.slice(0, 160) })
    if (this.errors.length > 10) this.errors.shift()
    this.push({ type: 'run_error', page: this.pageId(), detail: message.slice(0, 80) })
    this.touch()
  }

  rememberAssistant(text: string): void {
    this.assistantMsgs.push(text.slice(0, 220))
    if (this.assistantMsgs.length > 6) this.assistantMsgs.shift()
  }

  pageId(): string { return this.page?.page ?? routeToPage(this.route).page }

  snapshot(): Snapshot {
    const now = this.clock()
    const within = (ts: number, ms: number) => now - ts <= ms
    const info = routeToPage(this.route)
    return {
      route: this.route,
      page: this.pageId(),
      pageTitle: this.page?.title ?? info.title,
      params: this.page?.params ?? {},
      timeOnPageSec: Math.round((now - this.enteredAt) / 1000),
      idleSec: Math.round((now - this.lastActivityAt) / 1000),
      sessionMin: Math.round((now - this.sessionStart) / 60000),
      interactionsOnPage: this.interactionsOnPage,
      running: this.running,
      demoMode: this.demoMode,
      counts: {
        paramChanges60s: this.events.filter((e) => e.type === 'param_change' && within(e.ts, 60000)).length,
        runStarts240s: this.events.filter((e) => e.type === 'run_start' && within(e.ts, 240000)).length,
        errors180s: this.errors.filter((e) => within(e.ts, 180000)).length,
      },
      events: this.events.slice(-15),
      results: this.results.slice(-6),
      errors: this.errors.slice(-3),
      recentAssistantMessages: [...this.assistantMsgs],
    }
  }

  private push(e: Omit<NexusEvent, 'ts'>): void {
    this.events.push({ ...e, ts: this.clock() })
    if (this.events.length > 80) this.events.shift()
  }
}

export const nexusStore = new NexusContextStore()
