import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Play, RotateCcw, Trash2 } from 'lucide-react'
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
import { useFetch } from '../hooks/useFetch'
import Gantt from '../components/Gantt'
import { Card, Empty, ErrorBox, fmt, PageHead, Stat, useToast } from '../components/ui'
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
  fcfs: '#475569',
  priority: '#D97706',
  fuzzy: '#2563EB',
  aco: '#0F766E',
}

export default function ACOOptimization() {
  const procs = useFetch(api.processes)
  const savedRuns = useFetch(() => api.optRuns('aco'))
  const toast = useToast()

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

  const processCount = dataset === 'sample' ? 12 : procs.data?.length ?? 0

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
      setPlaybackGen(prev => {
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
      return
    }
    setBusy(true)
    setErr(null)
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
      toast('ok', `ACO Optimization #${res.id} completed (Avg Wait: ${fmt(res.ga_metrics.avg_waiting)})`)
    } catch (e) {
      setErr((e as Error).message)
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
  }

  const visibleHistory = result ? result.history.slice(0, Math.max(1, playbackGen)) : []
  const currentPoint = visibleHistory.length ? visibleHistory[visibleHistory.length - 1] : null
  const pids = result ? result.dataset.map(p => p.pid) : []

  const compSeries = (metric: 'avg_waiting' | 'avg_turnaround') =>
    result
      ? COMP_ALGS.map(a => ({
          name: COMP_SHORT[a],
          value: Number(result.comparison_metrics[a][metric].toFixed(4)),
          fill: COMP_COLOR[a],
        }))
      : []

  return (
    <>
      <PageHead
        title="Ant Colony Optimization (ACO)"
        sub="Pheromone-Guided Constructive Scheduling with Heuristic Desirability (AI312 Chapter 4)"
      >
        <button className="btn" type="button" onClick={resetDefaults}>
          <RotateCcw size={16} /> Reset defaults
        </button>
      </PageHead>

      {err && <ErrorBox error={err} />}

      <div className="grid g2">
        <Card title="ACO Configuration">
          <div className="form-grid">
            <label>
              Process Dataset
              <select value={dataset} onChange={e => setDataset(e.target.value as 'current' | 'sample')}>
                <option value="sample">Sample dataset (12 processes)</option>
                <option value="current">Current processes ({procs.data?.length ?? '…'})</option>
              </select>
            </label>
            <label>
              Optimization Objective
              <select value={objective} onChange={e => setObjective(e.target.value as GAObjective)}>
                <option value="avg_waiting">Minimize Avg Waiting Time</option>
                <option value="avg_turnaround">Minimize Avg Turnaround Time</option>
                <option value="makespan">Minimize Makespan</option>
              </select>
            </label>
            <label>
              Number of Ants (m)
              <input type="number" min={4} max={200} value={numAnts} onChange={e => setNumAnts(Number(e.target.value))} />
            </label>
            <label>
              Iterations
              <input type="number" min={1} max={500} value={iterations} onChange={e => setIterations(Number(e.target.value))} />
            </label>
            <label>
              Alpha (α — pheromone)
              <input type="number" min={0.1} max={5} step={0.1} value={alpha} onChange={e => setAlpha(Number(e.target.value))} />
            </label>
            <label>
              Beta (β — heuristic)
              <input type="number" min={0} max={5} step={0.1} value={beta} onChange={e => setBeta(Number(e.target.value))} />
            </label>
            <label>
              Evaporation Rate (ρ)
              <input type="number" min={0.01} max={0.99} step={0.05} value={evaporationRate} onChange={e => setEvaporationRate(Number(e.target.value))} />
            </label>
            <label>
              Deposit Strength (Q)
              <input type="number" min={0.1} max={1000} step={1} value={depositStrength} onChange={e => setDepositStrength(Number(e.target.value))} />
            </label>
            <label>
              Random Seed
              <input type="number" min={0} step={1} value={seed} onChange={e => setSeed(Number(e.target.value))} />
            </label>
            <label>
              Run Name (optional)
              <input value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="e.g. ACO Seed 42" />
            </label>
          </div>
          {validationError && <p className="ferr" style={{ marginTop: '.75rem' }}>{validationError}</p>}
        </Card>

        <Card title="Execution & Pheromone Construction">
          <ul className="steps">
            <li>Transition: <code>p(i→j) ∝ τ(i,j)^α · η(j)^β</code> with <code>η(j) = 1 / (burst + 0.25·arrival)</code></li>
            <li>Update: <code>τ ← (1 - ρ)·τ + Σ Q / (1 + f(x))</code> clamped to [0.01, 20.0]</li>
            <li>Constraint: Every ant constructs a complete permutation without duplicates or omissions</li>
            <li>Dataset: <b>{dataset === 'sample' ? 'Sample (12 processes)' : `Current (${processCount} processes)`}</b></li>
          </ul>
          <div className="row" style={{ marginBottom: '1rem' }}>
            <button className="btn primary lg" disabled={busy || Boolean(validationError)} onClick={startOptimization}>
              {busy ? <><Loader2 className="spin" size={18} /> Optimizing…</> : <><Play size={18} /> Start ACO Optimization</>}
            </button>
            {processCount === 0 && <Link className="btn" to="/processes">Add processes</Link>}
          </div>
          {result && (
            <div>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
                <span className="small">Iteration: <b>{playbackGen} / {result.history.length}</b></span>
                <span className="small muted">{playbackGen < result.history.length ? 'Replaying colony…' : `Completed in ${fmt(result.runtime_ms ?? 0, 1)} ms`}</span>
              </div>
              <div style={{ height: 10, background: 'var(--color-muted)', borderRadius: 999, overflow: 'hidden', border: '1px solid var(--line)', marginBottom: '.75rem' }}>
                <div style={{ height: '100%', width: `${(playbackGen / Math.max(1, result.history.length)) * 100}%`, background: '#0F766E', transition: 'width 80ms linear' }} />
              </div>
              {currentPoint && (
                <p className="small muted" style={{ margin: 0 }}>
                  Iter {currentPoint.generation} Best Fitness: <code>{currentPoint.best_fitness.toFixed(6)}</code> ·
                  Mean: <code>{currentPoint.mean_fitness.toFixed(6)}</code> ·
                  Diversity: <code>{(currentPoint.diversity * 100).toFixed(0)}%</code>
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      {result && (
        <>
          <div className="grid g5" style={{ marginBottom: '1rem' }}>
            <Stat label="Best Fitness F(x)" value={result.best_fitness.toFixed(6)} sub="1 / (1 + objective)" />
            <Stat label="Avg Waiting Time" value={fmt(result.ga_metrics.avg_waiting)} sub="time units" />
            <Stat label="Avg Turnaround Time" value={fmt(result.ga_metrics.avg_turnaround)} sub="time units" />
            <Stat label="Makespan" value={fmt(result.ga_metrics.makespan)} sub="completion time" />
            <Stat label="CPU Utilization" value={`${fmt(result.ga_metrics.cpu_utilization)}%`} sub={`runtime ${fmt(result.runtime_ms ?? 0, 1)} ms`} />
          </div>

          <Card title="Best Ant Tour & Decoded Execution Order">
            <div style={{ marginBottom: '.75rem' }}>
              <div className="small muted" style={{ marginBottom: '.35rem' }}>Best Ant Process Order</div>
              <div className="row">
                {result.best_chromosome.map((pid, idx) => (
                  <span key={`${pid}-${idx}`} className="badge" style={{ fontFamily: 'var(--mono)' }}>{idx + 1}. {pid}</span>
                ))}
              </div>
            </div>
            <div>
              <div className="small muted" style={{ marginBottom: '.35rem' }}>Decoded CPU Execution Order</div>
              <div className="row">
                {result.decoded_order.map((pid, idx) => (
                  <span key={`dec-${pid}-${idx}`} className="badge sample" style={{ fontFamily: 'var(--mono)' }}>{pid}</span>
                ))}
              </div>
            </div>
          </Card>

          <div className="grid g2">
            <Card title="Best Fitness vs Iteration">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} width={72} />
                  <Tooltip />
                  <Line type="monotone" dataKey="best_fitness" name="Best Fitness" stroke="#0F766E" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Mean Ant Fitness vs Iteration">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} width={72} />
                  <Tooltip />
                  <Line type="monotone" dataKey="mean_fitness" name="Mean Fitness" stroke="#2563EB" strokeWidth={2.5} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card title="ACO-Optimized Gantt Chart">
            <div className="tabs">
              {COMP_ALGS.map(a => (
                <button key={a} className={`tab ${compGanttAlg === a ? 'on' : ''}`} onClick={() => setCompGanttAlg(a)}>{COMP_LABEL[a]}</button>
              ))}
            </div>
            <Gantt timeline={result.comparison_timelines[compGanttAlg]} pids={pids} title={`${COMP_LABEL[compGanttAlg]} Schedule`} />
          </Card>

          <Card title="Scheduling Comparison (FCFS, Priority, Fuzzy, ACO)">
            <div className="grid g2" style={{ marginBottom: '1rem' }}>
              <div>
                <h3 style={{ marginBottom: '.5rem' }}>Average Waiting Time</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={compSeries('avg_waiting')}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" interval={0} />
                    <YAxis width={64} />
                    <Tooltip />
                    <Bar dataKey="value" name="Avg Waiting Time">
                      <LabelList dataKey="value" position="top" fontSize={12} fill="var(--ink)" formatter={(v: unknown) => Number(v).toFixed(2)} />
                      {compSeries('avg_waiting').map((d, i) => <Cell key={i} fill={d.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div>
                <h3 style={{ marginBottom: '.5rem' }}>Average Turnaround Time</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={compSeries('avg_turnaround')}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" interval={0} />
                    <YAxis width={64} />
                    <Tooltip />
                    <Bar dataKey="value" name="Avg Turnaround Time">
                      <LabelList dataKey="value" position="top" fontSize={12} fill="var(--ink)" formatter={(v: unknown) => Number(v).toFixed(2)} />
                      {compSeries('avg_turnaround').map((d, i) => <Cell key={i} fill={d.fill} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Algorithm</th><th className="num">Avg Waiting</th><th className="num">Avg Turnaround</th><th className="num">Makespan</th><th className="num">CPU Utilization %</th></tr></thead>
                <tbody>
                  {COMP_ALGS.map(a => {
                    const m = result.comparison_metrics[a]
                    return (
                      <tr key={a}><td><b>{COMP_LABEL[a]}</b></td><td className="num">{fmt(m.avg_waiting)}</td><td className="num">{fmt(m.avg_turnaround)}</td><td className="num">{fmt(m.makespan)}</td><td className="num">{fmt(m.cpu_utilization)}%</td></tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card title="Saved ACO Optimization Runs">
        {!savedRuns.data || savedRuns.data.length === 0 ? (
          <Empty text="No ACO runs saved yet. Configure parameters above and click Start ACO Optimization." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Name</th><th>Dataset</th><th className="num">Ants</th><th className="num">Iters</th><th className="num">Seed</th><th className="num">Best Fitness</th><th className="num">Avg Wait</th><th>Actions</th></tr></thead>
              <tbody>
                {savedRuns.data.map(run => (
                  <tr key={run.id}>
                    <td className="num">#{run.id}</td><td>{run.name}</td>
                    <td><span className="badge">{run.dataset_source} ({run.process_count})</span></td>
                    <td className="num">{String(run.config.num_ants ?? '—')}</td>
                    <td className="num">{String(run.config.iterations ?? '—')}</td>
                    <td className="num">{String(run.config.seed ?? '—')}</td>
                    <td className="num">{run.best_fitness.toFixed(6)}</td>
                    <td className="num">{fmt(run.ga_metrics.avg_waiting)}</td>
                    <td><div className="row"><button className="btn sm" onClick={() => loadRun(run.id)}>View</button><button className="btn sm danger" aria-label={`Delete ACO run ${run.id}`} onClick={() => deleteRun(run.id)}><Trash2 size={14} /></button></div></td>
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
