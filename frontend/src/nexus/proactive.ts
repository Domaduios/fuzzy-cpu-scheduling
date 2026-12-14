// NexusProactiveEngine: observes behavioral signals, enforces anti-spam/safety rules, and decides whether to interrupt.
import { NOT_LEARNABLE } from './knowledge.ts'
import type { Decision, NexusSettings, Signal, Snapshot } from './types.ts'

export interface EngineState {
  lastSpokeAt: number
  lastResultIdSeen: number
  lastErrorCountSeen: number
  usedTopics: Set<string>
  decisions: Decision[]
}

export function createEngineState(): EngineState {
  return {
    lastSpokeAt: 0,
    lastResultIdSeen: 0,
    lastErrorCountSeen: 0,
    usedTopics: new Set<string>(),
    decisions: [],
  }
}

export function detectUnusualParams(page: string, params: Record<string, unknown>): { key: string; value: unknown; en: string; ar: string }[] {
  const out: { key: string; value: unknown; en: string; ar: string }[] = []
  const n = (k: string) => (typeof params[k] === 'number' ? (params[k] as number) : undefined)
  if (page === 'ga') {
    const mp = n('mutationProb')
    if (mp !== undefined && mp < 0.03) out.push({ key: 'mutationProb', value: mp, en: 'very low mutation may stall exploration.', ar: 'معدل طفرة منخفض جداً قد يوقف الاستكشاف.' })
    if (mp !== undefined && mp > 0.6) out.push({ key: 'mutationProb', value: mp, en: 'very high mutation behaves like random search.', ar: 'معدل طفرة عالٍ جداً يحوّل البحث إلى عشوائي.' })
    const gen = n('generations')
    if (gen !== undefined && gen < 12) out.push({ key: 'generations', value: gen, en: 'few generations may stop before converging.', ar: 'عدد أجيال قليل قد يتوقف قبل التقارب.' })
  } else if (page === 'aco') {
    const rho = n('evaporationRate')
    if (rho !== undefined && rho > 0.85) out.push({ key: 'evaporationRate', value: rho, en: 'high evaporation erases pheromone trails almost immediately.', ar: 'معدل تبخر مرتفع يمحو أثر الفيرومون فوراً تقريباً.' })
    const beta = n('beta')
    if (beta !== undefined && beta === 0) out.push({ key: 'beta', value: beta, en: 'beta=0 disables the burst/arrival heuristic completely.', ar: 'بيتا=0 يعطّل الاسترشاد بالوصول والتنفيذ تماماً.' })
  } else if (page === 'pso') {
    const w = n('inertia')
    if (w !== undefined && w > 1.0) out.push({ key: 'inertia', value: w, en: 'inertia > 1.0 can make particle velocities diverge.', ar: 'قصور ذاتي أكبر من 1 قد يشتّت سرعة الجسيمات.' })
  }
  return out
}

export function evaluateSignals(
  snap: Snapshot,
  settings: NexusSettings,
  state: EngineState,
  opts: { now?: number; modalOpen?: boolean; chatOpen?: boolean } = {},
): { shouldCheck: boolean; signals: Signal[]; reason: string } {
  const now = opts.now ?? Date.now()
  if (!settings.enabled || !settings.proactiveEnabled) {
    return { shouldCheck: false, signals: [], reason: 'proactive_disabled' }
  }
  if (snap.running) return { shouldCheck: false, signals: [], reason: 'algorithm_running' }
  if (opts.modalOpen || opts.chatOpen) return { shouldCheck: false, signals: [], reason: 'ui_busy' }

  const signals: Signal[] = []

  // New result since last check (high priority, shorter cooldown 8s)
  const latest = snap.results[snap.results.length - 1]
  if (latest && latest.id > state.lastResultIdSeen) {
    state.lastResultIdSeen = latest.id
    signals.push({
      type: 'result',
      facts: { algo: latest.algo, avgWait: latest.avgWait, fitness: latest.fitness, totalResults: snap.results.length },
    })
  }

  // Cooldown check (32s for normal proactive checks; 8s if a brand-new result just arrived)
  const minGap = signals.length > 0 ? 8000 : 32000
  if (state.lastSpokeAt > 0 && now - state.lastSpokeAt < minGap) {
    return { shouldCheck: false, signals: [], reason: 'cooldown_active' }
  }

  if (snap.counts.errors180s >= 2 && snap.errors.length > state.lastErrorCountSeen) {
    state.lastErrorCountSeen = snap.errors.length
    const lastErr = snap.errors[snap.errors.length - 1]
    signals.push({ type: 'errors', facts: { count: snap.counts.errors180s, lastMessage: lastErr?.message ?? '' } })
  }

  const warnings = detectUnusualParams(snap.page, snap.params)
  if (warnings.length > 0 && snap.counts.paramChanges60s >= 1) {
    signals.push({ type: 'unusual_params', facts: { warnings } })
  }

  if (snap.counts.paramChanges60s >= 4 || snap.counts.runStarts240s >= 3) {
    const paramCounts: Record<string, number> = {}
    for (const e of snap.events) {
      if (e.type === 'param_change' && e.detail) {
        const k = e.detail.split(':')[0]
        paramCounts[k] = (paramCounts[k] ?? 0) + 1
      }
    }
    const topParams = Object.entries(paramCounts).sort((a, b) => b[1] - a[1]).map(([k]) => k)
    signals.push({
      type: 'param_churn',
      facts: { paramChanges: snap.counts.paramChanges60s, runStarts: snap.counts.runStarts240s, topParams },
    })
  }

  if (snap.idleSec >= 28 && !signals.length) {
    signals.push({ type: 'idle', facts: { idleSec: snap.idleSec, page: snap.page } })
  } else if (snap.timeOnPageSec >= 18 && !NOT_LEARNABLE.has(snap.page) && !signals.length) {
    signals.push({ type: 'learning', facts: { timeOnPageSec: snap.timeOnPageSec, page: snap.page } })
  }

  if (snap.sessionMin >= 25 && !signals.length) {
    signals.push({ type: 'long_session', facts: { sessionMin: snap.sessionMin } })
  }

  if (!signals.length) {
    return { shouldCheck: false, signals: [], reason: 'no_worthy_signals' }
  }
  return { shouldCheck: true, signals, reason: 'signals_ready' }
}
