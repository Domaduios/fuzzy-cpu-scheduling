import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bug, Loader2, Play, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { SAMPLE_PROCESSES } from '../services/localFuzzyBackend'
import { useFetch } from '../hooks/useFetch'
import { useRobot } from '../context/RobotContext'
import { nexusStore } from '../nexus/context'
import Gantt from '../components/Gantt'
import { Card, Empty, ErrorBox, fmt, Stat, useToast } from '../components/ui'
import type { ComparisonAlgo, GAObjective, GAOptimizationDetail } from '../types'

const COMP_ALGS: ComparisonAlgo[] = ['fcfs', 'priority', 'fuzzy', 'aco']
const COMP_LABEL: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Conventional Priority',
  fuzzy: 'Fuzzy Scheduling',
  aco: 'ACO-Optimized',
}
const COMP_SHORT: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Priority',
  fuzzy: 'Fuzzy',
  aco: 'ACO',
}
const COMP_COLOR: Record<string, string> = {
  fcfs: '#64748B',
  priority: '#F59E0B',
  fuzzy: '#38BDF8',
  aco: '#10B981',
}

export default function ACOOptimization() {
  const procs = useFetch(api.processes)
  const savedRuns = useFetch(() => api.optRuns('aco'))
  const toast = useToast()
  const { notifyRobot } = useRobot()

  const [dataset, setDataset] = useState<'current' | 'sample'>('sample')
  const [name, setName] = useState('')
  const [numAnts, setNumAnts] = useState(30)
  const [iterations, setIterations] = useState(60)
  const [alpha, setAlpha] = useState(1.0)
  const [beta, setBeta] = useState(2.0)
  const [evaporationRate, setEvaporationRate] = useState(0.3)
  const [depositStrength, setDepositStrength] = useState(10.0)
  const [objective, setObjective] = useState<GAObjective>('avg_waiting')
  const [seed, setSeed] = useState(42)

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<GAOptimizationDetail | null>(null)
  const [playbackGen, setPlaybackGen] = useState(0)
  const [compGanttAlg, setCompGanttAlg] = useState<ComparisonAlgo>('aco')

  useEffect(() => {
    nexusStore.setPage({
      page: 'aco',
      title: 'Ant Colony Optimization (ACO)',
      params: {
        dataset,
        numAnts,
        iterations,
        alpha,
        beta,
        evaporationRate,
        depositStrength,
        objective,
        seed,
      },
    })
  }, [dataset, numAnts, iterations, alpha, beta, evaporationRate, depositStrength, objective, seed])

  const activeProcs = useMemo(
    () => (dataset === 'sample' ? SAMPLE_PROCESSES : procs.data ?? []),
    [dataset, procs.data],
  )
  const processCount = activeProcs.length

  // Real ACO heuristic desirability eta_j = 1 / max(1, B_j + 0.25 * A_j) and initial transition probability
  const heuristicPreview = useMemo(() => {
    if (!activeProcs.length) return []
    const items = activeProcs.map((p) => {
      const eta = 1 / Math.max(1.0, p.burst + 0.25 * p.arrival)
      const weight = Math.pow(1.0, alpha) * Math.pow(eta, beta)
      return { pid: p.pid, arrival: p.arrival, burst: p.burst, eta, weight }
    })
    const totalW = items.reduce((s, x) => s + x.weight, 0) || 1
    const maxProb = Math.max(...items.map((x) => x.weight / totalW)) || 1
    return items
      .map((x) => ({
        ...x,
        prob: (x.weight / totalW) * 100,
        barPct: Math.round(((x.weight / totalW) / maxProb) * 100),
      }))
      .sort((a, b) => b.prob - a.prob)
  }, [activeProcs, alpha, beta])

  const validationError = useMemo(() => {
    if (processCount === 0) return 'Selected dataset has no processes. Add processes or choose Sample.'
    if (numAnts < 4 || numAnts > 200) return 'Number of ants must be between 4 and 200.'
    if (iterations < 1 || iterations > 500) return 'Iterations must be between 1 and 500.'
    if (alpha < 0.1 || alpha > 5) return 'Alpha (α) must be between 0.1 and 5.'
    if (beta < 0 || beta > 5) return 'Beta (β) must be between 0 and 5.'
    if (evaporationRate < 0.01 || evaporationRate >= 1) return 'Evaporation rate (ρ) must be in [0.01, 1.0).'
    if (depositStrength < 0.1 || depositStrength > 1000) return 'Deposit strength (Q) must be between 0.1 and 1000.'
    if (seed < 0 || !Number.isInteger(seed)) return 'Random seed must be a non-negative integer.'
    return null
  }, [processCount, numAnts, iterations, alpha, beta, evaporationRate, depositStrength, seed])

  useEffect(() => {
    if (!result || !result.history.length) return
    const total = result.history.length
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setPlaybackGen(total)
      return
    }
    setPlaybackGen(1)
    const stepMs = Math.max(12, Math.min(40, Math.floor(900 / total)))
    const timer = setInterval(() => {
      setPlaybackGen((prev) => {
        if (prev >= total) {
          clearInterval(timer)
          return total
        }
        return prev + 1
      })
    }, stepMs)
    return () => clearInterval(timer)
  }, [result])

  const startOptimization = async () => {
    if (validationError) {
      setErr(validationError)
      nexusStore.recordError(validationError)
      notifyRobot('error', validationError)
      return
    }
    setBusy(true)
    setErr(null)
    nexusStore.recordRunStart('aco')
    notifyRobot('processing', `Dispatching ${numAnts} ants across ${iterations} iterations...`)
    try {
      const res = await api.runACO({
        dataset,
        name: name.trim() || null,
        num_ants: numAnts,
        iterations,
        alpha,
        beta,
        evaporation_rate: evaporationRate,
        deposit_strength: depositStrength,
        objective,
        seed,
      })
      setResult(res)
      setCompGanttAlg('aco')
      savedRuns.reload()
      nexusStore.recordResult({
        algo: 'aco',
        config: { num_ants: numAnts, iterations, alpha, beta, evaporation_rate: evaporationRate, deposit_strength: depositStrength, seed },
        avgWait: res.ga_metrics.avg_waiting,
        avgTurnaround: res.ga_metrics.avg_turnaround,
        fitness: res.best_fitness,
        makespan: res.ga_metrics.makespan,
        runtimeMs: res.runtime_ms,
        baselines: {
          fcfs: res.comparison_metrics?.fcfs?.avg_waiting,
          priority: res.comparison_metrics?.priority?.avg_waiting,
          fuzzy: res.comparison_metrics?.fuzzy?.avg_waiting,
        },
      })
      toast('ok', `ACO Optimization #${res.id} completed (Avg Wait: ${fmt(res.ga_metrics.avg_waiting)})`)
      notifyRobot('success', `ACO converged! Best Avg Wait: ${fmt(res.ga_metrics.avg_waiting)}`)
    } catch (e) {
      const msg = (e as Error).message
      setErr(msg)
      nexusStore.recordError(msg)
      notifyRobot('error', msg)
    } finally {
      setBusy(false)
    }
  }

  const loadRun = async (id: number) => {
    setErr(null)
    try {
      const detail = await api.optRunDetail(id)
      setResult(detail)
      setPlaybackGen(detail.history.length)
      setCompGanttAlg('aco')
      notifyRobot('click', `Loaded saved ACO run #${id}`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const deleteRun = async (id: number) => {
    try {
      await api.deleteOptRun(id)
      if (result?.id === id) setResult(null)
      savedRuns.reload()
      toast('ok', `Deleted ACO run #${id}`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const resetDefaults = () => {
    setNumAnts(30)
    setIterations(60)
    setAlpha(1.0)
    setBeta(2.0)
    setEvaporationRate(0.3)
    setDepositStrength(10.0)
    setObjective('avg_waiting')
    setSeed(42)
    notifyRobot('click', 'ACO colony parameters reset to defaults.')
  }

  const visibleHistory = result ? result.history.slice(0, Math.max(1, playbackGen)) : []
  const currentPoint = visibleHistory.length ? visibleHistory[visibleHistory.length - 1] : null
  const pids = result ? result.dataset.map((p) => p.pid) : []

  const compSeries = (metric: 'avg_waiting' | 'avg_turnaround') =>
    result
      ? COMP_ALGS.map((a) => ({
          name: COMP_SHORT[a],
          value: Number(result.comparison_metrics[a][metric].toFixed(4)),
          fill: COMP_COLOR[a],
        }))
      : []

  return (
    <>
      {/* ACO Laboratory Hero */}
      <section className="algo-hero aco">
        <div>
          <div className="algo-kicker">
            <Bug size={13} /> SWARM INTELLIGENCE · AI312 CHAPTER 4
          </div>
          <h1>Ant Colony Optimization (ACO) Laboratory</h1>
          <p className="muted" style={{ margin: '0.45rem 0 0.7rem', maxWidth: '64ch' }}>
            {numAnts} artificial ants probabilistically construct complete, duplicate-free CPU dispatch permutations
            guided by edge pheromone trails <code>τ(i,j)</code> and burst-arrival heuristic desirability{' '}
            <code>η(j) = 1 / max(1, B_j + 0.25·A_j)</code>.
          </p>
          <div className="lab-pipeline">
            <span className="pipe-step">1. Init τ₀ = 1.0</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">2. Prob p ∝ τ^α · η^β</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">3. Evaporate (1−ρ)τ</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">4. Deposit Q/(1+f)</span>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0, background: 'rgba(6, 10, 20, 0.55)' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.4rem' }}>
            <strong className="small"><Sparkles size={14} style={{ verticalAlign: -2 }} /> Colony Telemetry</strong>
            <span className="badge">{busy ? 'Foraging…' : result ? 'Converged' : 'Ready'}</span>
          </div>
          <svg viewBox="0 0 320 110" style={{ width: '100%', height: 'auto', display: 'block' }} aria-hidden="true">
            <path d="M24 84 Q90 18 160 54 T296 28" fill="none" stroke="#10B981" strokeWidth="3" strokeDasharray="6 4" opacity="0.7" />
            <path d="M24 84 Q110 96 180 62 T296 28" fill="none" stroke="#38BDF8" strokeWidth="1.8" opacity="0.45" />
            {[
              { x: 24, y: 84, t: 'P1' },
              { x: 96, y: 42, t: 'P5' },
              { x: 165, y: 54, t: 'P9' },
              { x: 234, y: 44, t: 'P2' },
              { x: 296, y: 28, t: 'P12' },
            ].map((n) => (
              <g key={n.t}>
                <circle cx={n.x} cy={n.y} r="12" fill="#0F182C" stroke="#10B981" strokeWidth="2" />
                <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#E8EFFA" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                  {n.t}
                </text>
              </g>
            ))}
          </svg>
          <div className="row small muted" style={{ justifyContent: 'space-between', marginTop: '0.35rem' }}>
            <span>Ants: <strong>{numAnts}</strong></span>
            <span>α={alpha} · β={beta}</span>
            <span>ρ={evaporationRate} · Q={depositStrength}</span>
          </div>
        </div>
      </section>

      {err && <ErrorBox error={err} />}

      {/* Configuration Lab + Live Heuristic Desirability Visualizer */}
      <div className="grid g2">
        <Card
          title="1. ACO Configuration Laboratory"
          right={
            <button className="btn sm" onClick={resetDefaults} type="button">
              <RotateCcw size={14} /> Reset defaults
            </button>
          }
        >
          <div className="form-grid">
            <label>
              Process Dataset
              <select value={dataset} onChange={(e) => setDataset(e.target.value as 'current' | 'sample')}>
                <option value="sample">Sample dataset (12 processes)</option>
                <option value="current">Current dataset ({procs.data?.length ?? 0} processes)</option>
              </select>
            </label>
            <label>
              Optimization Objective
              <select value={objective} onChange={(e) => setObjective(e.target.value as GAObjective)}>
                <option value="avg_waiting">Minimize Avg Waiting Time</option>
                <option value="avg_turnaround">Minimize Avg Turnaround Time</option>
              </select>
            </label>
            <label>
              Number of Ants (m)
              <input type="number" min={4} max={200} value={numAnts} onChange={(e) => setNumAnts(Number(e.target.value))} />
            </label>
            <label>
              Iterations
              <input type="number" min={1} max={500} value={iterations} onChange={(e) => setIterations(Number(e.target.value))} />
            </label>
            <label>
              Alpha (α — pheromone weight)
              <input type="number" min={0.1} max={5} step={0.1} value={alpha} onChange={(e) => setAlpha(Number(e.target.value))} />
            </label>
            <label>
              Beta (β — heuristic weight)
              <input type="number" min={0} max={5} step={0.1} value={beta} onChange={(e) => setBeta(Number(e.target.value))} />
            </label>
            <label>
              Evaporation Rate (ρ)
              <input type="number" min={0.01} max={0.99} step={0.05} value={evaporationRate} onChange={(e) => setEvaporationRate(Number(e.target.value))} />
            </label>
            <label>
              Deposit Strength (Q)
              <input type="number" min={0.1} max={1000} step={1} value={depositStrength} onChange={(e) => setDepositStrength(Number(e.target.value))} />
            </label>
            <label>
              Random Seed
              <input type="number" min={0} step={1} value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
            </label>
            <label>
              Run Name (optional)
              <input type="text" maxLength={80} placeholder="e.g. ACO Seed 42" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          </div>
          <div className="row" style={{ marginTop: '1rem' }}>
            <button className="btn primary lg" onClick={startOptimization} disabled={busy || !!validationError}>
              {busy ? <Loader2 size={17} className="spin" /> : <Play size={17} />}
              {busy ? 'Ants Constructing Schedules…' : 'Start ACO Optimization'}
            </button>
            {validationError && <span className="ferr">{validationError}</span>}
          </div>
        </Card>

        <Card
          title="2. Heuristic Desirability & Transition Probability (Live)"
          right={<span className="badge">τ₀=1.0 · β={beta}</span>}
        >
          <p className="muted small" style={{ marginTop: 0 }}>
            Before pheromone accumulation, each ant weights candidate processes by{' '}
            <code>p(j) ∝ τ₀^α · η(j)^β</code>. Adjust <strong>Beta (β)</strong> on the left to observe how strongly
            shorter bursts and earlier arrivals dominate initial selection:
          </p>
          {heuristicPreview.length === 0 ? (
            <Empty text="No processes in selected dataset." />
          ) : (
            <div style={{ maxHeight: 270, overflowY: 'auto', paddingRight: 4 }}>
              {heuristicPreview.map((item) => (
                <div key={item.pid} className="heuristic-row">
                  <code style={{ textAlign: 'center' }}>{item.pid}</code>
                  <div className="h-bar-bg" title={`Arrival=${item.arrival}, Burst=${item.burst}, η=${item.eta.toFixed(4)}`}>
                    <div className="h-bar-fill" style={{ width: `${item.barPct}%` }} />
                  </div>
                  <span className="small muted" style={{ fontFamily: 'var(--mono)', textAlign: 'right' }}>
                    {item.prob.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="small muted" style={{ marginTop: '0.6rem' }}>
            Pheromone clamp: <code>[0.01, 20.0]</code> · Guarantee: every ant visits each PID exactly once.
          </div>
        </Card>
      </div>

      {/* Results & Visualizations */}
      {result && (
        <>
          <div className="grid g5" style={{ marginBottom: '1rem' }}>
            <Stat label="Best Fitness F(x)" value={result.best_fitness.toFixed(6)} sub="1 / (1 + objective)" />
            <Stat label="Avg Waiting Time" value={fmt(result.ga_metrics.avg_waiting)} sub="time units" />
            <Stat label="Avg Turnaround Time" value={fmt(result.ga_metrics.avg_turnaround)} sub="time units" />
            <Stat label="Makespan" value={fmt(result.ga_metrics.makespan)} sub="completion time" />
            <Stat label="CPU Utilization" value={`${fmt(result.ga_metrics.cpu_utilization)}%`} sub={`runtime ${fmt(result.runtime_ms ?? 0, 1)} ms`} />
          </div>

          <Card
            title="3. Best Ant Tour & Decoded Execution Sequence"
            right={
              <span className="badge">
                Iteration {currentPoint?.generation ?? result.history.length} / {result.history.length}
              </span>
            }
          >
            <div className="small muted">Best Pheromone-Guided Priority Order:</div>
            <div className="tour-track">
              {result.best_chromosome.map((pid, idx) => (
                <span key={`${pid}-${idx}`} className="tour-node">
                  <span className="muted" style={{ fontSize: '0.7rem' }}>#{idx + 1}</span>
                  <span>{pid}</span>
                </span>
              ))}
            </div>
            <div className="small muted" style={{ marginTop: '0.4rem' }}>
              Non-Preemptive CPU Dispatch Order: <strong>{result.decoded_order.join(' → ')}</strong>
            </div>
          </Card>

          <div className="grid g2">
            <Card title="4. Best Ant Fitness vs Iteration">
              <ResponsiveContainer width="100%" height={270}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} tickFormatter={(v) => Number(v).toFixed(4)} />
                  <Tooltip formatter={(v) => Number(v).toFixed(6)} />
                  <Line type="monotone" dataKey="best_fitness" name="Best Fitness" stroke="#10B981" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="5. Mean Ant Fitness vs Iteration">
              <ResponsiveContainer width="100%" height={270}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} tickFormatter={(v) => Number(v).toFixed(4)} />
                  <Tooltip formatter={(v) => Number(v).toFixed(6)} />
                  <Line type="monotone" dataKey="mean_fitness" name="Mean Ant Fitness" stroke="#38BDF8" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card title="6. ACO-Optimized Gantt Chart vs Baselines">
            <div className="tabs">
              {COMP_ALGS.map((a) => (
                <button key={a} type="button" className={`tab ${compGanttAlg === a ? 'on' : ''}`} onClick={() => setCompGanttAlg(a)}>
                  {COMP_LABEL[a]}
                </button>
              ))}
            </div>
            <Gantt title={`${COMP_LABEL[compGanttAlg]} Schedule`} timeline={result.comparison_timelines[compGanttAlg]} pids={pids} />
          </Card>

          <div className="grid g2">
            <Card title="7. Scheduling Algorithm Comparison (Same Dataset)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={compSeries('avg_waiting')}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" name="Avg Waiting" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {compSeries('avg_waiting').map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                    <LabelList dataKey="value" position="top" formatter={(v) => Number(v).toFixed(2)} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>

            <Card title="8. Comparison Summary Table">
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Algorithm</th>
                      <th className="num">Avg Waiting</th>
                      <th className="num">Avg Turnaround</th>
                      <th className="num">Makespan</th>
                      <th className="num">CPU Util %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMP_ALGS.map((a) => {
                      const m = result.comparison_metrics[a]
                      return (
                        <tr key={a}>
                          <td><strong>{COMP_LABEL[a]}</strong></td>
                          <td className="num">{fmt(m.avg_waiting)}</td>
                          <td className="num">{fmt(m.avg_turnaround)}</td>
                          <td className="num">{fmt(m.makespan)}</td>
                          <td className="num">{fmt(m.cpu_utilization)}%</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Saved ACO Runs */}
      <Card title="Saved ACO Optimization Runs" right={<Link className="btn sm" to="/opt-compare">Compare GA vs PSO vs ACO</Link>}>
        {savedRuns.loading ? (
          <div className="muted small">Loading saved ACO runs…</div>
        ) : !savedRuns.data?.length ? (
          <Empty text="No saved ACO runs yet. Configure parameters above and click Start ACO Optimization." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Dataset</th>
                  <th className="num">Ants</th>
                  <th className="num">Iters</th>
                  <th className="num">Seed</th>
                  <th className="num">Best Fitness</th>
                  <th className="num">Avg Wait</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedRuns.data.map((r) => (
                  <tr key={r.id}>
                    <td>#{r.id}</td>
                    <td>{r.name}</td>
                    <td><span className="badge">{r.dataset_source} ({r.process_count})</span></td>
                    <td className="num">{String(r.config.num_ants ?? '-')}</td>
                    <td className="num">{String(r.config.iterations ?? '-')}</td>
                    <td className="num">{String(r.config.seed ?? '-')}</td>
                    <td className="num">{r.best_fitness.toFixed(6)}</td>
                    <td className="num">{fmt(r.ga_metrics.avg_waiting)}</td>
                    <td className="row">
                      <button type="button" className="btn sm" onClick={() => loadRun(r.id)}>View</button>
                      <button type="button" className="btn sm danger" onClick={() => deleteRun(r.id)} aria-label={`Delete ACO run #${r.id}`}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
