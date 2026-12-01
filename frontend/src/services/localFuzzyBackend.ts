import type * as T from '../types'

const WAITING_SETS: Record<string, number[]> = {
  Short: [0, 0, 15, 40],
  Medium: [20, 50, 80],
  Long: [60, 85, 100, 100],
}
const IMPORTANCE_SETS: Record<string, number[]> = {
  Low: [0, 0, 2, 5],
  Medium: [2.5, 5, 7.5],
  High: [5, 8, 10, 10],
}
const PRIORITY_SETS: Record<string, number[]> = {
  'Very Low': [0, 0, 10, 25],
  Low: [10, 30, 50],
  Medium: [30, 50, 70],
  High: [50, 70, 90],
  'Very High': [75, 90, 100, 100],
}
const RULES: Array<[string, string, string]> = [
  ['Short', 'Low', 'Very Low'],
  ['Short', 'Medium', 'Low'],
  ['Short', 'High', 'Medium'],
  ['Medium', 'Low', 'Low'],
  ['Medium', 'Medium', 'Medium'],
  ['Medium', 'High', 'High'],
  ['Long', 'Low', 'Medium'],
  ['Long', 'Medium', 'High'],
  ['Long', 'High', 'Very High'],
]

function mu(x: number, params: number[]): number {
  const [a, b, c, d] = params.length === 3 ? [params[0], params[1], params[1], params[2]] : params
  const up = b === a ? 1 : Math.max(0, Math.min(1, (x - a) / (b - a)))
  const down = d === c ? 1 : Math.max(0, Math.min(1, (d - x) / (d - c)))
  let val = Math.min(up, down)
  if (b === a && x < a) val = 0
  if (d === c && x > d) val = 0
  return val
}

const UNIVERSE = Array.from({ length: 201 }, (_, i) => i * 0.5)
const OUT_MF: Record<string, number[]> = Object.fromEntries(
  Object.entries(PRIORITY_SETS).map(([k, p]) => [k, UNIVERSE.map((x) => mu(x, p))])
)

function inferLocal(waiting: number, importance: number): T.InferResp {
  const w = Math.max(0, Math.min(100, waiting))
  const imp = Math.max(0, Math.min(10, importance))
  const wm = Object.fromEntries(Object.entries(WAITING_SETS).map(([k, p]) => [k, mu(w, p)]))
  const im = Object.fromEntries(Object.entries(IMPORTANCE_SETS).map(([k, p]) => [k, mu(imp, p)]))

  const agg = new Array<number>(UNIVERSE.length).fill(0)
  const rule_strengths = RULES.map(([wl, il, ol]) => {
    const s = Math.min(wm[wl], im[il])
    const mf = OUT_MF[ol]
    for (let i = 0; i < UNIVERSE.length; i++) {
      agg[i] = Math.max(agg[i], Math.min(s, mf[i]))
    }
    return { waiting: wl, importance: il, priority: ol, strength: Number(s.toFixed(4)) }
  })

  let num = 0
  let den = 0
  for (let i = 0; i < UNIVERSE.length; i++) {
    num += agg[i] * UNIVERSE[i]
    den += agg[i]
  }
  const score = den > 0 ? Number((num / den).toFixed(4)) : 50
  const aggregated = UNIVERSE.filter((_, i) => i % 2 === 0).map((x, idx) => ({
    x,
    mu: Number(agg[idx * 2].toFixed(4)),
  }))

  return { score, waiting_memberships: wm, importance_memberships: im, rule_strengths, aggregated }
}

function simulateAlgo(procs: T.ProcessIn[], algorithm: T.Algo): { results: T.ResultRow[]; timeline: T.Segment[]; metrics: T.Metrics } {
  const pending = [...procs].sort((a, b) => a.arrival - b.arrival || a.pid.localeCompare(b.pid))
  const results: T.ResultRow[] = []
  const timeline: T.Segment[] = []
  let clock = pending.length ? pending[0].arrival : 0
  const t0 = clock

  while (pending.length > 0) {
    const ready = pending.filter((p) => p.arrival <= clock)
    if (ready.length === 0) {
      const nxt = Math.min(...pending.map((p) => p.arrival))
      timeline.push({ type: 'idle', pid: null, start: clock, end: nxt })
      clock = nxt
      continue
    }

    const scores = new Map<string, number>()
    for (const p of ready) {
      if (algorithm === 'fuzzy') scores.set(p.pid, inferLocal(clock - p.arrival, p.importance).score)
      else if (algorithm === 'priority') scores.set(p.pid, Math.floor(p.importance + 0.5))
      else scores.set(p.pid, 0)
    }

    ready.sort((a, b) => {
      const sa = scores.get(a.pid) ?? 0
      const sb = scores.get(b.pid) ?? 0
      if (algorithm !== 'fcfs' && Math.abs(sb - sa) > 1e-9) return sb - sa
      if (a.arrival !== b.arrival) return a.arrival - b.arrival
      return a.pid.localeCompare(b.pid)
    })

    const sel = ready[0]
    const start = clock
    const end = clock + sel.burst
    const tat = end - sel.arrival
    results.push({
      algorithm,
      pid: sel.pid,
      exec_order: results.length + 1,
      arrival: sel.arrival,
      burst: sel.burst,
      importance: sel.importance,
      decision_waiting: Number((clock - sel.arrival).toFixed(4)),
      priority_score: Number((scores.get(sel.pid) ?? 0).toFixed(4)),
      start,
      completion: end,
      waiting: Number((tat - sel.burst).toFixed(4)),
      turnaround: Number(tat.toFixed(4)),
      response: Number((start - sel.arrival).toFixed(4)),
    })
    timeline.push({ type: 'run', pid: sel.pid, start, end })
    clock = end
    const idx = pending.findIndex((p) => p.pid === sel.pid)
    if (idx >= 0) pending.splice(idx, 1)
  }

  const n = results.length
  const busy = results.reduce((s, r) => s + r.burst, 0)
  const interval = n ? clock - t0 : 0
  const avg = (fn: (r: T.ResultRow) => number) => (n ? Number((results.reduce((s, r) => s + fn(r), 0) / n).toFixed(4)) : 0)

  return {
    results,
    timeline,
    metrics: {
      avg_waiting: avg((r) => r.waiting),
      avg_turnaround: avg((r) => r.turnaround),
      avg_response: avg((r) => r.response),
      cpu_utilization: interval ? Number(((100 * busy) / interval).toFixed(4)) : 0,
      throughput: interval ? Number((n / interval).toFixed(6)) : 0,
      makespan: clock,
      interval_start: t0,
    },
  }
}

const SAMPLE_PROCESSES: T.ProcessIn[] = [
  { pid: 'P1', arrival: 0, burst: 14, importance: 8 },
  { pid: 'P2', arrival: 2, burst: 6, importance: 4 },
  { pid: 'P3', arrival: 4, burst: 10, importance: 9 },
  { pid: 'P4', arrival: 6, burst: 4, importance: 2 },
  { pid: 'P5', arrival: 8, burst: 12, importance: 6 },
  { pid: 'P6', arrival: 10, burst: 8, importance: 3 },
  { pid: 'P7', arrival: 12, burst: 16, importance: 7 },
  { pid: 'P8', arrival: 15, burst: 5, importance: 5 },
  { pid: 'P9', arrival: 18, burst: 9, importance: 1 },
  { pid: 'P10', arrival: 20, burst: 7, importance: 10 },
  { pid: 'P11', arrival: 24, burst: 11, importance: 4 },
  { pid: 'P12', arrival: 28, burst: 6, importance: 8 },
]

const PROCS_KEY = 'fuzzysched_demo_procs_v1'
const RUNS_KEY = 'fuzzysched_demo_runs_v1'
const GA_RUNS_KEY = 'fuzzysched_demo_ga_runs_v1'

function loadProcs(): T.ProcessRow[] {
  try {
    const raw = localStorage.getItem(PROCS_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  const seeded = SAMPLE_PROCESSES.map((p, idx) => ({
    ...p,
    id: idx + 1,
    is_sample: true,
    created_at: new Date().toISOString(),
  }))
  try { localStorage.setItem(PROCS_KEY, JSON.stringify(seeded)) } catch { /* ignore */ }
  return seeded
}

function saveProcs(rows: T.ProcessRow[]) {
  try { localStorage.setItem(PROCS_KEY, JSON.stringify(rows)) } catch { /* ignore */ }
}

function createRunRecord(id: number, procs: T.ProcessIn[], algorithm: T.Algo, dataset: 'current' | 'sample', name: string): T.RunDetail {
  const fuzzy = simulateAlgo(procs, 'fuzzy')
  const priority = simulateAlgo(procs, 'priority')
  const fcfs = simulateAlgo(procs, 'fcfs')
  return {
    id,
    name: name || `Simulation #${id}`,
    selected_algorithm: algorithm,
    dataset_source: dataset,
    status: 'completed',
    created_at: new Date().toISOString(),
    process_count: procs.length,
    metrics: { fuzzy: fuzzy.metrics, priority: priority.metrics, fcfs: fcfs.metrics },
    config: { engine: 'Mamdani (Client-Side Fallback)' },
    dataset: procs,
    timelines: { fuzzy: fuzzy.timeline, priority: priority.timeline, fcfs: fcfs.timeline },
    results: [...fuzzy.results, ...priority.results, ...fcfs.results],
  }
}

function loadRuns(): T.RunDetail[] {
  try {
    const raw = localStorage.getItem(RUNS_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  const initial = [createRunRecord(1, SAMPLE_PROCESSES, 'fuzzy', 'sample', 'Sample Workload (12 Processes)')]
  try { localStorage.setItem(RUNS_KEY, JSON.stringify(initial)) } catch { /* ignore */ }
  return initial
}

function saveRuns(runs: T.RunDetail[]) {
  try { localStorage.setItem(RUNS_KEY, JSON.stringify(runs)) } catch { /* ignore */ }
}

function buildCurve(rangeMax: number, sets: Record<string, number[]>): Record<string, number>[] {
  const steps = 40
  const out: Record<string, number>[] = []
  for (let i = 0; i <= steps; i++) {
    const x = Number(((rangeMax * i) / steps).toFixed(2))
    const pt: Record<string, number> = { x }
    for (const [k, p] of Object.entries(sets)) pt[k] = Number(mu(x, p).toFixed(4))
    out.push(pt)
  }
  return out
}

export const localFuzzyApi = {
  health: async (): Promise<{ status: string }> => ({ status: 'ok' }),
  dashboard: async (): Promise<T.Dashboard> => {
    const procs = loadProcs()
    const runs = loadRuns()
    const latest = runs[0] ?? null
    const avgOf = (key: 'avg_waiting' | 'avg_turnaround' | 'avg_response') =>
      runs.length ? Number((runs.reduce((s, r) => s + r.metrics[r.selected_algorithm][key], 0) / runs.length).toFixed(2)) : null
    return {
      total_processes: procs.length,
      simulations: runs.length,
      avg_waiting: avgOf('avg_waiting'),
      avg_turnaround: avgOf('avg_turnaround'),
      avg_response: avgOf('avg_response'),
      latest,
      recent: runs.slice(0, 5).map((r) => ({
        id: r.id,
        name: r.name,
        algorithm: r.selected_algorithm,
        avg_waiting: r.metrics[r.selected_algorithm].avg_waiting,
        avg_turnaround: r.metrics[r.selected_algorithm].avg_turnaround,
        avg_response: r.metrics[r.selected_algorithm].avg_response,
      })),
    }
  },
  processes: async () => loadProcs(),
  addProcess: async (p: T.ProcessIn) => {
    const rows = loadProcs()
    const nextId = rows.length ? Math.max(...rows.map((r) => r.id)) + 1 : 1
    const created: T.ProcessRow = { ...p, id: nextId, is_sample: false, created_at: new Date().toISOString() }
    saveProcs([...rows, created])
    return created
  },
  updateProcess: async (id: number, p: T.ProcessIn) => {
    const rows = loadProcs().map((r) => (r.id === id ? { ...r, ...p } : r))
    saveProcs(rows)
    return rows.find((r) => r.id === id)!
  },
  deleteProcess: async (id: number) => {
    saveProcs(loadProcs().filter((r) => r.id !== id))
  },
  clearProcesses: async () => {
    saveProcs([])
  },
  loadSample: async () => {
    const seeded = SAMPLE_PROCESSES.map((p, idx) => ({
      ...p,
      id: idx + 1,
      is_sample: true,
      created_at: new Date().toISOString(),
    }))
    saveProcs(seeded)
    return seeded
  },
  run: async (algorithm: T.Algo, dataset: 'current' | 'sample', name: string): Promise<T.RunSummary> => {
    const procs = dataset === 'sample' ? SAMPLE_PROCESSES : loadProcs()
    const runs = loadRuns()
    const nextId = runs.length ? Math.max(...runs.map((r) => r.id)) + 1 : 1
    const created = createRunRecord(nextId, procs, algorithm, dataset, name)
    saveRuns([created, ...runs])
    return created
  },
  runs: async () => loadRuns(),
  run_detail: async (id: number) => loadRuns().find((r) => r.id === id) ?? loadRuns()[0],
  deleteRun: async (id: number) => {
    saveRuns(loadRuns().filter((r) => r.id !== id))
  },
  results: async (id: number, algorithm?: T.Algo): Promise<T.ResultsResp> => {
    const run = loadRuns().find((r) => r.id === id) ?? loadRuns()[0]
    const algo = algorithm ?? run.selected_algorithm
    return {
      id: run.id,
      algorithm: algo,
      label:
        algo === 'fuzzy'
          ? 'Fuzzy-Based Priority'
          : algo === 'priority'
          ? 'Conventional Priority'
          : 'FCFS',
      metrics: run.metrics[algo],
      timeline: run.timelines[algo],
      results: run.results.filter((r) => r.algorithm === algo),
    }
  },
  comparison: async (id: number): Promise<T.CompareResp> => {
    const run = loadRuns().find((r) => r.id === id) ?? loadRuns()[0]
    return { id: run.id, name: run.name, metrics: run.metrics, timelines: run.timelines }
  },
  fuzzyConfig: async (): Promise<T.FuzzyConfig> => ({
    settings: {
      Inference: 'Mamdani',
      'AND Method': 'min',
      Implication: 'min (clipping)',
      Aggregation: 'max',
      Defuzzification: 'centroid',
      Resolution: 0.5,
    },
    editable: false,
    note: 'Interactive Mamdani fuzzy inference engine running client-side.',
    membership_functions: {
      waiting: {
        name: 'Waiting Time',
        range: [0, 100],
        sets: WAITING_SETS,
        types: { Short: 'trapezoid', Medium: 'triangle', Long: 'trapezoid' },
        curve: buildCurve(100, WAITING_SETS),
      },
      importance: {
        name: 'Importance',
        range: [0, 10],
        sets: IMPORTANCE_SETS,
        types: { Low: 'trapezoid', Medium: 'triangle', High: 'trapezoid' },
        curve: buildCurve(10, IMPORTANCE_SETS),
      },
      priority: {
        name: 'Priority Score',
        range: [0, 100],
        sets: PRIORITY_SETS,
        types: { 'Very Low': 'trapezoid', Low: 'triangle', Medium: 'triangle', High: 'triangle', 'Very High': 'trapezoid' },
        curve: buildCurve(100, PRIORITY_SETS),
      },
    },
    rules: RULES.map(([waiting, importance, priority], idx) => ({
      id: idx + 1,
      waiting,
      importance,
      priority,
      text: `IF Waiting is ${waiting} AND Importance is ${importance} THEN Priority is ${priority}`,
    })),
  }),
  infer: async (waiting: number, importance: number) => inferLocal(waiting, importance),
  runGA: async (body: T.GAOptimizeRequest): Promise<T.GAOptimizationDetail> => {
    const procs = body.dataset === 'sample' ? SAMPLE_PROCESSES : loadProcs()
    if (!procs.length) throw new Error('The dataset is empty. Add processes or load the sample dataset first.')
    const detail = runGALocal(procs, body)
    const existing = loadGARuns()
    const nextId = existing.length ? Math.max(...existing.map((r) => r.id)) + 1 : 1
    const saved: T.GAOptimizationDetail = { ...detail, id: nextId }
    saveGARuns([saved, ...existing])
    return saved
  },
  gaRuns: async (): Promise<T.GAOptimizationSummary[]> => loadGARuns(),
  gaRunDetail: async (id: number): Promise<T.GAOptimizationDetail> => {
    const found = loadGARuns().find((r) => r.id === id)
    if (!found) throw new Error(`GA optimization run ${id} not found`)
    return found
  },
  deleteGARun: async (id: number): Promise<void> => {
    saveGARuns(loadGARuns().filter((r) => r.id !== id))
  },
}

function loadGARuns(): T.GAOptimizationDetail[] {
  try {
    const raw = localStorage.getItem(GA_RUNS_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return []
}

function saveGARuns(runs: T.GAOptimizationDetail[]): void {
  localStorage.setItem(GA_RUNS_KEY, JSON.stringify(runs.slice(0, 30)))
}

function makeRng(seed: number) {
  let state = (seed >>> 0) || 1
  const next = () => {
    state = (state + 0x6D2B79F5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const randInt = (max: number) => Math.floor(next() * max)
  const shuffle = <X>(arr: X[]): X[] => {
    const copy = [...arr]
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randInt(i + 1)
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
  }
  return { next, randInt, shuffle }
}

function simulateOrderLocal(procs: T.ProcessIn[], order: string[]) {
  const rank = new Map(order.map((pid, idx) => [pid, idx]))
  const pending = [...procs].sort((a, b) => (a.arrival - b.arrival) || a.pid.localeCompare(b.pid))
  const results: T.GAResultRow[] = []
  const timeline: T.Segment[] = []
  let clock = pending.length ? pending[0].arrival : 0
  const t0 = clock

  while (pending.length) {
    const ready = pending.filter((p) => p.arrival <= clock)
    if (!ready.length) {
      const nxt = Math.min(...pending.map((p) => p.arrival))
      timeline.push({ type: 'idle', pid: null, start: clock, end: nxt })
      clock = nxt
      continue
    }
    ready.sort((a, b) => (rank.get(a.pid)! - rank.get(b.pid)!) || (a.arrival - b.arrival) || a.pid.localeCompare(b.pid))
    const sel = ready[0]
    const start = clock
    const end = clock + sel.burst
    const tat = end - sel.arrival
    results.push({
      algorithm: 'ga',
      pid: sel.pid,
      exec_order: results.length + 1,
      arrival: sel.arrival,
      burst: sel.burst,
      importance: sel.importance,
      decision_waiting: Number((clock - sel.arrival).toFixed(4)),
      priority_score: procs.length - rank.get(sel.pid)!,
      start,
      completion: end,
      waiting: Number((tat - sel.burst).toFixed(4)),
      turnaround: Number(tat.toFixed(4)),
      response: Number((start - sel.arrival).toFixed(4)),
    })
    timeline.push({ type: 'run', pid: sel.pid, start, end })
    clock = end
    const idx = pending.findIndex((p) => p.pid === sel.pid)
    if (idx >= 0) pending.splice(idx, 1)
  }

  const n = results.length
  const busy = results.reduce((s, r) => s + r.burst, 0)
  const interval = n ? clock - t0 : 0
  const avg = (fn: (r: T.GAResultRow) => number) => (n ? Number((results.reduce((s, r) => s + fn(r), 0) / n).toFixed(4)) : 0)
  return {
    results,
    timeline,
    metrics: {
      avg_waiting: avg((r) => r.waiting),
      avg_turnaround: avg((r) => r.turnaround),
      avg_response: avg((r) => r.response),
      cpu_utilization: interval ? Number(((100 * busy) / interval).toFixed(4)) : 0,
      throughput: interval ? Number((n / interval).toFixed(6)) : 0,
      makespan: clock,
      interval_start: t0,
    },
  }
}

function runGALocal(procs: T.ProcessIn[], body: T.GAOptimizeRequest): Omit<T.GAOptimizationDetail, 'id'> {
  const rng = makeRng(body.seed)
  const pids = procs.map((p) => p.pid)
  let population = Array.from({ length: body.population_size }, () => rng.shuffle(pids))
  const history: T.GAGenerationPoint[] = []
  let globalBestChrom = [...population[0]]
  let globalBestFit = -1
  let globalBestObj = Infinity

  const ox = (p1: string[], p2: string[]): [string[], string[]] => {
    const n = p1.length
    if (n < 2) return [[...p1], [...p2]]
    let a = rng.randInt(n)
    let b = rng.randInt(n)
    while (b === a) b = rng.randInt(n)
    const [c1, c2] = a < b ? [a, b] : [b, a]
    const build = (pa: string[], pb: string[]) => {
      const child = new Array<string>(n)
      const slice = new Set<string>()
      for (let i = c1; i <= c2; i++) {
        child[i] = pa[i]
        slice.add(pa[i])
      }
      const fill: string[] = []
      for (let off = 0; off < n; off++) {
        const g = pb[(c2 + 1 + off) % n]
        if (!slice.has(g)) fill.push(g)
      }
      let pos = (c2 + 1) % n
      for (const g of fill) {
        child[pos] = g
        pos = (pos + 1) % n
      }
      return child
    }
    return [build(p1, p2), build(p2, p1)]
  }

  for (let gen = 1; gen <= body.generations; gen++) {
    const sims = population.map((ch) => simulateOrderLocal(procs, ch))
    const objs = sims.map((s) => s.metrics[body.objective])
    const fits = objs.map((o) => 1 / (1 + Math.max(0, o)))

    let bestIdx = 0
    for (let i = 1; i < fits.length; i++) if (fits[i] > fits[bestIdx]) bestIdx = i
    if (fits[bestIdx] > globalBestFit) {
      globalBestFit = fits[bestIdx]
      globalBestObj = objs[bestIdx]
      globalBestChrom = [...population[bestIdx]]
    }

    const meanFit = fits.reduce((s, f) => s + f, 0) / fits.length
    const worstFit = Math.min(...fits)
    const uniqueCount = new Set(population.map((c) => c.join('|'))).size
    history.push({
      generation: gen,
      best_fitness: Number(fits[bestIdx].toFixed(6)),
      mean_fitness: Number(meanFit.toFixed(6)),
      worst_fitness: Number(worstFit.toFixed(6)),
      best_objective: Number(objs[bestIdx].toFixed(4)),
      diversity: Number((uniqueCount / population.length).toFixed(4)),
      best_chromosome: [...population[bestIdx]],
    })

    if (gen === body.generations) break

    const ranked = population.map((_, i) => i).sort((a, b) => fits[b] - fits[a])
    const nextPop = ranked.slice(0, body.elitism_count).map((i) => [...population[i]])

    const selectParent = () => {
      if (body.selection_method === 'roulette') {
        const total = fits.reduce((s, f) => s + f, 0)
        const pick = rng.next() * total
        let acc = 0
        for (let i = 0; i < population.length; i++) {
          acc += fits[i]
          if (acc >= pick) return [...population[i]]
        }
        return [...population[population.length - 1]]
      }
      let win = rng.randInt(population.length)
      for (let t = 1; t < body.tournament_size; t++) {
        const cand = rng.randInt(population.length)
        if (fits[cand] > fits[win]) win = cand
      }
      return [...population[win]]
    }

    const mutate = (ch: string[]) => {
      const m = [...ch]
      if (m.length >= 2 && rng.next() < body.mutation_prob) {
        const i = rng.randInt(m.length)
        let j = rng.randInt(m.length)
        while (j === i) j = rng.randInt(m.length)
        ;[m[i], m[j]] = [m[j], m[i]]
      }
      return m
    }

    while (nextPop.length < body.population_size) {
      const p1 = selectParent()
      const p2 = selectParent()
      const [c1, c2] = rng.next() < body.crossover_prob ? ox(p1, p2) : [[...p1], [...p2]]
      nextPop.push(mutate(c1))
      if (nextPop.length < body.population_size) nextPop.push(mutate(c2))
    }
    population = nextPop
  }

  const bestSim = simulateOrderLocal(procs, globalBestChrom)
  const fcfs = simulateAlgo(procs, 'fcfs')
  const priority = simulateAlgo(procs, 'priority')
  const fuzzy = simulateAlgo(procs, 'fuzzy')

  return {
    name: body.name || `GA Optimization (seed=${body.seed})`,
    dataset_source: body.dataset,
    status: 'completed',
    created_at: new Date().toISOString(),
    process_count: procs.length,
    config: { ...body },
    best_chromosome: globalBestChrom,
    decoded_order: bestSim.results.map((r) => r.pid),
    best_fitness: Number(globalBestFit.toFixed(6)),
    best_objective: Number(globalBestObj.toFixed(4)),
    ga_metrics: bestSim.metrics,
    ga_timeline: bestSim.timeline,
    ga_results: bestSim.results,
    history,
    dataset: procs,
    comparison_metrics: { fcfs: fcfs.metrics, priority: priority.metrics, fuzzy: fuzzy.metrics, ga: bestSim.metrics },
    comparison_timelines: { fcfs: fcfs.timeline, priority: priority.timeline, fuzzy: fuzzy.timeline, ga: bestSim.timeline },
  }
}
