import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Play, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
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
import { useRobot } from '../context/RobotContext'
import { nexusStore } from '../nexus/context'
import Gantt from '../components/Gantt'
import { Card, Empty, ErrorBox, fmt, PageHead, Stat, useToast } from '../components/ui'
import type { ComparisonAlgo, GAObjective, GAOptimizationDetail } from '../types'

const COMP_ALGS: ComparisonAlgo[] = ['fcfs', 'priority', 'fuzzy', 'pso']
const COMP_LABEL: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Conventional Priority',
  fuzzy: 'Fuzzy Scheduling',
  pso: 'PSO-Optimized',
}
const COMP_SHORT: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Priority',
  fuzzy: 'Fuzzy',
  pso: 'PSO',
}
const COMP_COLOR: Record<string, string> = {
  fcfs: '#475569',
  priority: '#D97706',
  fuzzy: '#2563EB',
  pso: '#7C3AED',
}

export default function PSOOptimization() {
  const procs = useFetch(api.processes)
  const savedRuns = useFetch(() => api.optRuns('pso'))
  const toast = useToast()
  const { notifyRobot } = useRobot()

  const [dataset, setDataset] = useState<'current' | 'sample'>('sample')
  const [name, setName] = useState('')
  const [swarmSize, setSwarmSize] = useState(40)
  const [iterations, setIterations] = useState(60)
  const [inertia, setInertia] = useState(0.7)
  const [cognitive, setCognitive] = useState(1.5)
  const [social, setSocial] = useState(1.5)
  const [vMax, setVMax] = useState(0.5)
  const [objective, setObjective] = useState<GAObjective>('avg_waiting')
  const [seed, setSeed] = useState(42)

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<GAOptimizationDetail | null>(null)
  const [playbackGen, setPlaybackGen] = useState(0)
  const [compGanttAlg, setCompGanttAlg] = useState<ComparisonAlgo>('pso')

  useEffect(() => {
    nexusStore.setPage({
      page: 'pso',
      title: 'Particle Swarm Optimization (PSO)',
      params: {
        dataset,
        swarmSize,
        iterations,
        inertia,
        cognitive,
        social,
        vMax,
        objective,
        seed,
      },
    })
  }, [dataset, swarmSize, iterations, inertia, cognitive, social, vMax, objective, seed])

  const processCount = dataset === 'sample' ? 12 : procs.data?.length ?? 0

  const validationError = useMemo(() => {
    if (processCount === 0) return 'Selected dataset has no processes. Add processes or choose Sample.'
    if (swarmSize < 4 || swarmSize > 500) return 'Swarm size must be between 4 and 500.'
    if (iterations < 1 || iterations > 500) return 'Iterations must be between 1 and 500.'
    if (inertia < 0 || inertia > 1.5) return 'Inertia weight (ω) must be between 0 and 1.5.'
    if (cognitive < 0 || cognitive > 4) return 'Cognitive coefficient (c1) must be between 0 and 4.'
    if (social < 0 || social > 4) return 'Social coefficient (c2) must be between 0 and 4.'
    if (vMax < 0.05 || vMax > 1) return 'Max velocity (v_max) must be between 0.05 and 1.'
    if (seed < 0 || !Number.isInteger(seed)) return 'Random seed must be a non-negative integer.'
    return null
  }, [processCount, swarmSize, iterations, inertia, cognitive, social, vMax, seed])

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
      nexusStore.recordError(validationError)
      notifyRobot('error', validationError)
      return
    }
    setBusy(true)
    setErr(null)
    nexusStore.recordRunStart('pso')
    notifyRobot('processing', `Updating ${swarmSize} PSO particles across ${iterations} iterations...`)
    try {
      const res = await api.runPSO({
        dataset,
        name: name.trim() || null,
        swarm_size: swarmSize,
        iterations,
        inertia,
        cognitive,
        social,
        v_max: vMax,
        objective,
        seed,
      })
      setResult(res)
      setCompGanttAlg('pso')
      savedRuns.reload()
      nexusStore.recordResult({
        algo: 'pso',
        config: { swarm_size: swarmSize, iterations, inertia, cognitive, social, v_max: vMax, seed },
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
      toast('ok', `PSO Optimization #${res.id} completed (Avg Wait: ${fmt(res.ga_metrics.avg_waiting)})`)
      notifyRobot('success', `PSO converged! Best Avg Wait: ${fmt(res.ga_metrics.avg_waiting)}`)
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
      setCompGanttAlg('pso')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const deleteRun = async (id: number) => {
    try {
      await api.deleteOptRun(id)
      if (result?.id === id) setResult(null)
      savedRuns.reload()
      toast('ok', `Deleted PSO run #${id}`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const resetDefaults = () => {
    setSwarmSize(40)
    setIterations(60)
    setInertia(0.7)
    setCognitive(1.5)
    setSocial(1.5)
    setVMax(0.5)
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
      <section className="algo-hero pso">
        <div>
          <div className="algo-kicker"><Sparkles size={13} /> SWARM INTELLIGENCE · AI312 CHAPTER 4</div>
          <h1>Particle Swarm Optimization (PSO) Laboratory</h1>
          <p className="muted" style={{ margin: '0.45rem 0 0.7rem', maxWidth: '64ch' }}>
            Swarm of <strong>{swarmSize} particles</strong> navigates <code>[0, 1]^n</code> over{' '}
            <strong>{iterations} iterations</strong> using Random-Key sorting (<code>argsort</code>) with inertia{' '}
            <code>ω={inertia}</code>, cognitive <code>c₁={cognitive}</code>, and social <code>c₂={social}</code>.
          </p>
          <div className="lab-pipeline">
            <span className="pipe-step">1. Init x,v ∈ [0,1]ⁿ</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">2. Argsort Keys</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">3. Update p_best &amp; g_best</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">4. Reflect Clip</span>
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0, background: 'rgba(6, 10, 20, 0.55)' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong className="small">Swarm Kinematics</strong>
            <div className="row">
              <span className="badge">{busy ? 'Swarming…' : result ? 'Converged' : 'Ready'}</span>
              <button className="btn sm" type="button" onClick={resetDefaults}><RotateCcw size={13} /> Reset</button>
            </div>
          </div>
          <div className="small muted">Velocity: <code>v ← ωv + c₁r₁(p−x) + c₂r₂(g−x)</code></div>
          <div className="small muted" style={{ marginTop: '0.35rem' }}>Boundary: <code>clip(x + v, 0, 1), v *= -0.5</code></div>
          <div className="small" style={{ marginTop: '0.55rem' }}>
            {result ? `Global Best Avg Wait: ${fmt(result.ga_metrics.avg_waiting)} · Runtime: ${fmt(result.runtime_ms ?? 0, 1)} ms` : 'Start PSO to converge swarm onto optimal schedule.'}
          </div>
        </div>
      </section>

      {err && <ErrorBox error={err} />}

      <div className="grid g2">
        <Card title="PSO Configuration">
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
              Swarm Size
              <input type="number" min={4} max={500} value={swarmSize} onChange={e => setSwarmSize(Number(e.target.value))} />
            </label>
            <label>
              Iterations
              <input type="number" min={1} max={500} value={iterations} onChange={e => setIterations(Number(e.target.value))} />
            </label>
            <label>
              Inertia Weight (ω)
              <input type="number" min={0} max={1.5} step={0.05} value={inertia} onChange={e => setInertia(Number(e.target.value))} />
            </label>
            <label>
              Cognitive (c1)
              <input type="number" min={0} max={4} step={0.1} value={cognitive} onChange={e => setCognitive(Number(e.target.value))} />
            </label>
            <label>
              Social (c2)
              <input type="number" min={0} max={4} step={0.1} value={social} onChange={e => setSocial(Number(e.target.value))} />
            </label>
            <label>
              Max Velocity (v_max)
              <input type="number" min={0.05} max={1} step={0.05} value={vMax} onChange={e => setVMax(Number(e.target.value))} />
            </label>
            <label>
              Random Seed
              <input type="number" min={0} step={1} value={seed} onChange={e => setSeed(Number(e.target.value))} />
            </label>
            <label>
              Run Name (optional)
              <input value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="e.g. PSO Seed 42" />
            </label>
          </div>
          {validationError && <p className="ferr" style={{ marginTop: '.75rem' }}>{validationError}</p>}
        </Card>

        <Card title="Execution & Swarm State">
          <ul className="steps">
            <li>Representation: <b>Random-Key continuous vector x ∈ [0, 1]^n → sorted PID permutation</b></li>
            <li>Update: <code>v(t+1) = ω·v + c1·r1·(pbest - x) + c2·r2·(gbest - x)</code></li>
            <li>Fitness: <code>F(x) = 1 / (1 + f(x))</code> · Zero duplicated or omitted processes</li>
            <li>Dataset: <b>{dataset === 'sample' ? 'Sample (12 processes)' : `Current (${processCount} processes)`}</b></li>
          </ul>
          <div className="row" style={{ marginBottom: '1rem' }}>
            <button className="btn primary lg" disabled={busy || Boolean(validationError)} onClick={startOptimization}>
              {busy ? <><Loader2 className="spin" size={18} /> Optimizing…</> : <><Play size={18} /> Start PSO Optimization</>}
            </button>
            {processCount === 0 && <Link className="btn" to="/processes">Add processes</Link>}
          </div>
          {result && (
            <div>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
                <span className="small">Iteration: <b>{playbackGen} / {result.history.length}</b></span>
                <span className="small muted">{playbackGen < result.history.length ? 'Replaying swarm…' : `Completed in ${fmt(result.runtime_ms ?? 0, 1)} ms`}</span>
              </div>
              <div style={{ height: 10, background: 'var(--color-muted)', borderRadius: 999, overflow: 'hidden', border: '1px solid var(--line)', marginBottom: '.75rem' }}>
                <div style={{ height: '100%', width: `${(playbackGen / Math.max(1, result.history.length)) * 100}%`, background: '#7C3AED', transition: 'width 80ms linear' }} />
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

          <Card title="Global Best Permutation & Decoded Execution Order">
            <div style={{ marginBottom: '.75rem' }}>
              <div className="small muted" style={{ marginBottom: '.35rem' }}>Global Best Priority Permutation</div>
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
                  <Line type="monotone" dataKey="best_fitness" name="Best Fitness" stroke="#7C3AED" strokeWidth={2.5} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Mean Swarm Fitness vs Iteration">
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

          <Card title="PSO-Optimized Gantt Chart">
            <div className="tabs">
              {COMP_ALGS.map(a => (
                <button key={a} className={`tab ${compGanttAlg === a ? 'on' : ''}`} onClick={() => setCompGanttAlg(a)}>{COMP_LABEL[a]}</button>
              ))}
            </div>
            <Gantt timeline={result.comparison_timelines[compGanttAlg]} pids={pids} title={`${COMP_LABEL[compGanttAlg]} Schedule`} />
          </Card>

          <Card title="Scheduling Comparison (FCFS, Priority, Fuzzy, PSO)">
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

      <Card title="Saved PSO Optimization Runs">
        {!savedRuns.data || savedRuns.data.length === 0 ? (
          <Empty text="No PSO runs saved yet. Configure parameters above and click Start PSO Optimization." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Name</th><th>Dataset</th><th className="num">Swarm</th><th className="num">Iters</th><th className="num">Seed</th><th className="num">Best Fitness</th><th className="num">Avg Wait</th><th>Actions</th></tr></thead>
              <tbody>
                {savedRuns.data.map(run => (
                  <tr key={run.id}>
                    <td className="num">#{run.id}</td><td>{run.name}</td>
                    <td><span className="badge">{run.dataset_source} ({run.process_count})</span></td>
                    <td className="num">{String(run.config.swarm_size ?? '—')}</td>
                    <td className="num">{String(run.config.iterations ?? '—')}</td>
                    <td className="num">{String(run.config.seed ?? '—')}</td>
                    <td className="num">{run.best_fitness.toFixed(6)}</td>
                    <td className="num">{fmt(run.ga_metrics.avg_waiting)}</td>
                    <td><div className="row"><button className="btn sm" onClick={() => loadRun(run.id)}>View</button><button className="btn sm danger" aria-label={`Delete PSO run ${run.id}`} onClick={() => deleteRun(run.id)}><Trash2 size={14} /></button></div></td>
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
