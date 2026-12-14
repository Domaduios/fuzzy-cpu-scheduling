import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Dna, Loader2, Play, RotateCcw, Trash2 } from 'lucide-react'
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
import type {
  ComparisonAlgo,
  GAObjective,
  GAOptimizationDetail,
  SelectionMethod,
} from '../types'

const COMP_ALGS: ComparisonAlgo[] = ['fcfs', 'priority', 'fuzzy', 'ga']
const COMP_LABEL: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Conventional Priority',
  fuzzy: 'Fuzzy Scheduling',
  ga: 'GA-Optimized',
}
const COMP_SHORT: Record<string, string> = {
  fcfs: 'FCFS',
  priority: 'Priority',
  fuzzy: 'Fuzzy',
  ga: 'GA',
}
const COMP_COLOR: Record<string, string> = {
  fcfs: '#475569',
  priority: '#D97706',
  fuzzy: '#2563EB',
  ga: '#15803D',
}

export default function GAOptimization() {
  const procs = useFetch(api.processes)
  const savedRuns = useFetch(api.gaRuns)
  const toast = useToast()
  const { notifyRobot } = useRobot()

  // Configuration state
  const [dataset, setDataset] = useState<'current' | 'sample'>('sample')
  const [name, setName] = useState('')
  const [populationSize, setPopulationSize] = useState(40)
  const [generations, setGenerations] = useState(60)
  const [crossoverProb, setCrossoverProb] = useState(0.85)
  const [mutationProb, setMutationProb] = useState(0.15)
  const [elitismCount, setElitismCount] = useState(2)
  const [selectionMethod, setSelectionMethod] = useState<SelectionMethod>('tournament')
  const [tournamentSize, setTournamentSize] = useState(3)
  const [objective, setObjective] = useState<GAObjective>('avg_waiting')
  const [seed, setSeed] = useState(42)

  useEffect(() => {
    nexusStore.setPage({
      page: 'ga',
      title: 'Genetic Algorithm (GA)',
      params: {
        dataset,
        populationSize,
        generations,
        crossoverProb,
        mutationProb,
        elitismCount,
        selectionMethod,
        tournamentSize,
        objective,
        seed,
      },
    })
  }, [dataset, populationSize, generations, crossoverProb, mutationProb, elitismCount, selectionMethod, tournamentSize, objective, seed])

  // Execution & result state
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<GAOptimizationDetail | null>(null)
  const [playbackGen, setPlaybackGen] = useState<number>(0)
  const [compGanttAlg, setCompGanttAlg] = useState<ComparisonAlgo>('ga')

  const processCount = dataset === 'sample' ? 12 : procs.data?.length ?? 0

  const validationError = useMemo(() => {
    if (processCount === 0) return 'Selected dataset has no processes. Add processes or choose Sample.'
    if (populationSize < 4 || populationSize > 500) return 'Population size must be between 4 and 500.'
    if (generations < 1 || generations > 500) return 'Generations must be between 1 and 500.'
    if (crossoverProb < 0 || crossoverProb > 1) return 'Crossover probability must be between 0 and 1.'
    if (mutationProb < 0 || mutationProb > 1) return 'Mutation probability must be between 0 and 1.'
    if (elitismCount < 0 || elitismCount >= populationSize) return 'Elitism count must be >= 0 and less than population size.'
    if (selectionMethod === 'tournament' && (tournamentSize < 2 || tournamentSize > populationSize)) {
      return 'Tournament size must be between 2 and population size.'
    }
    if (seed < 0 || !Number.isInteger(seed)) return 'Random seed must be a non-negative integer.'
    return null
  }, [processCount, populationSize, generations, crossoverProb, mutationProb, elitismCount, selectionMethod, tournamentSize, seed])

  // Animate generation progress when a new result arrives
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
    nexusStore.recordRunStart('ga')
    notifyRobot('processing', `Evolving ${populationSize} GA chromosomes for ${generations} generations...`)
    try {
      const res = await api.runGA({
        dataset,
        name: name.trim() || null,
        population_size: populationSize,
        generations,
        crossover_prob: crossoverProb,
        mutation_prob: mutationProb,
        elitism_count: elitismCount,
        selection_method: selectionMethod,
        tournament_size: tournamentSize,
        objective,
        seed,
      })
      setResult(res)
      setCompGanttAlg('ga')
      savedRuns.reload()
      nexusStore.recordResult({
        algo: 'ga',
        config: { population_size: populationSize, generations, crossover_prob: crossoverProb, mutation_prob: mutationProb, elitism_count: elitismCount, seed },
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
      toast('ok', `GA Optimization #${res.id} completed (Avg Wait: ${fmt(res.ga_metrics.avg_waiting)})`)
      notifyRobot('success', `GA converged! Best Avg Wait: ${fmt(res.ga_metrics.avg_waiting)}`)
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
      const detail = await api.gaRunDetail(id)
      setResult(detail)
      setPlaybackGen(detail.history.length)
      setCompGanttAlg('ga')
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const deleteRun = async (id: number) => {
    try {
      await api.deleteGARun(id)
      if (result?.id === id) setResult(null)
      savedRuns.reload()
      toast('ok', `Deleted GA run #${id}`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const resetDefaults = () => {
    setPopulationSize(40)
    setGenerations(60)
    setCrossoverProb(0.85)
    setMutationProb(0.15)
    setElitismCount(2)
    setSelectionMethod('tournament')
    setTournamentSize(3)
    setObjective('avg_waiting')
    setSeed(42)
  }

  const visibleHistory = result ? result.history.slice(0, Math.max(1, playbackGen)) : []
  const currentGenPoint = visibleHistory.length ? visibleHistory[visibleHistory.length - 1] : null
  const pids = result ? result.dataset.map(p => p.pid) : []

  const compSeries = (metric: 'avg_waiting' | 'avg_turnaround' | 'makespan' | 'cpu_utilization') =>
    result
      ? COMP_ALGS.map(a => ({
          name: COMP_SHORT[a],
          value: Number(result.comparison_metrics[a][metric].toFixed(4)),
          fill: COMP_COLOR[a],
        }))
      : []

  const bestWaitAlgo = result
    ? COMP_ALGS.reduce((best, a) =>
        result.comparison_metrics[a].avg_waiting < result.comparison_metrics[best].avg_waiting ? a : best
      , 'fcfs' as ComparisonAlgo)
    : null

  return (
    <>
      <section className="algo-hero ga">
        <div>
          <div className="algo-kicker"><Dna size={13} /> EVOLUTIONARY COMPUTATION · AI312 CHAPTER 3</div>
          <h1>Genetic Algorithm (GA) Optimization Laboratory</h1>
          <p className="muted" style={{ margin: '0.45rem 0 0.7rem', maxWidth: '64ch' }}>
            Evolves a population of <strong>{populationSize} permutation chromosomes</strong> over{' '}
            <strong>{generations} generations</strong> using Order Crossover (<code>OX1</code>), Swap Mutation (
            <code>p_m={mutationProb}</code>), and Elitism (<code>E={elitismCount}</code>) to minimize Average Waiting Time.
          </p>
          <div className="lab-pipeline">
            <span className="pipe-step">1. Permutation Pop</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">2. {selectionMethod === 'tournament' ? `Tournament k=${tournamentSize}` : 'Roulette'}</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">3. OX1 Crossover ({crossoverProb})</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">4. Swap + Elitism</span>
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0, background: 'rgba(6, 10, 20, 0.55)' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.45rem' }}>
            <strong className="small">Evolutionary Telemetry</strong>
            <div className="row">
              <span className="badge">{busy ? 'Evolving…' : result ? 'Converged' : 'Ready'}</span>
              <button className="btn sm" type="button" onClick={resetDefaults}><RotateCcw size={13} /> Reset</button>
            </div>
          </div>
          <div className="small muted">Fitness Mapping: <code>F(x) = 1 / (1 + f(x)) ∈ (0, 1]</code></div>
          <div className="tour-track" style={{ marginTop: '0.55rem' }}>
            {(result?.best_chromosome ?? ['P1', 'P5', 'P9', 'P2', 'P7', 'P4']).slice(0, 6).map((pid, idx) => (
              <span key={`${pid}-${idx}`} className="tour-node">{pid}</span>
            ))}
            <span className="small muted">…</span>
          </div>
          <div className="small muted">
            {result ? `Best Avg Wait: ${fmt(result.ga_metrics.avg_waiting)} · F(x) = ${result.best_fitness.toFixed(6)}` : 'Run GA to evolve optimal PID order.'}
          </div>
        </div>
      </section>

      {err && <ErrorBox error={err} />}

      <div className="grid g2">
        <Card title="GA Configuration">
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
              Population Size
              <input
                type="number"
                min={4}
                max={500}
                value={populationSize}
                onChange={e => setPopulationSize(Number(e.target.value))}
              />
            </label>
            <label>
              Generations
              <input
                type="number"
                min={1}
                max={500}
                value={generations}
                onChange={e => setGenerations(Number(e.target.value))}
              />
            </label>
            <label>
              Crossover Probability
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={crossoverProb}
                onChange={e => setCrossoverProb(Number(e.target.value))}
              />
            </label>
            <label>
              Mutation Probability
              <input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={mutationProb}
                onChange={e => setMutationProb(Number(e.target.value))}
              />
            </label>
            <label>
              Elitism Count
              <input
                type="number"
                min={0}
                max={Math.max(0, populationSize - 1)}
                value={elitismCount}
                onChange={e => setElitismCount(Number(e.target.value))}
              />
            </label>
            <label>
              Selection Method
              <select value={selectionMethod} onChange={e => setSelectionMethod(e.target.value as SelectionMethod)}>
                <option value="tournament">Tournament Selection</option>
                <option value="roulette">Roulette-Wheel Selection</option>
              </select>
            </label>
            {selectionMethod === 'tournament' && (
              <label>
                Tournament Size (k)
                <input
                  type="number"
                  min={2}
                  max={Math.min(20, populationSize)}
                  value={tournamentSize}
                  onChange={e => setTournamentSize(Number(e.target.value))}
                />
              </label>
            )}
            <label>
              Random Seed
              <input
                type="number"
                min={0}
                step={1}
                value={seed}
                onChange={e => setSeed(Number(e.target.value))}
              />
            </label>
            <label>
              Run Name (optional)
              <input
                value={name}
                maxLength={100}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Seed 42 experiment"
              />
            </label>
          </div>
          {validationError && <p className="ferr" style={{ marginTop: '.75rem' }}>{validationError}</p>}
        </Card>

        <Card title="Execution & Progress">
          <ul className="steps">
            <li>Representation: <b>Permutation encoding</b> (each process appears exactly once)</li>
            <li>Crossover: <b>Order Crossover (OX1)</b> · Mutation: <b>Swap Mutation</b></li>
            <li>Fitness: <code>F(x) = 1 / (1 + f(x))</code> (higher fitness = lower waiting time)</li>
            <li>Dataset: <b>{dataset === 'sample' ? 'Sample (12 processes)' : `Current (${processCount} processes)`}</b></li>
          </ul>
          <div className="row" style={{ marginBottom: '1rem' }}>
            <button
              className="btn primary lg"
              disabled={busy || Boolean(validationError)}
              onClick={startOptimization}
            >
              {busy ? <><Loader2 className="spin" size={18} /> Optimizing…</> : <><Play size={18} /> Start Optimization</>}
            </button>
            {processCount === 0 && (
              <Link className="btn" to="/processes">Add processes</Link>
            )}
          </div>

          {result && (
            <div>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
                <span className="small">
                  Generation: <b>{playbackGen} / {result.history.length}</b>
                </span>
                <span className="small muted">
                  {playbackGen < result.history.length ? 'Replaying evolution…' : 'Evolution complete'}
                </span>
              </div>
              <div
                style={{
                  height: 10,
                  background: 'var(--color-muted)',
                  borderRadius: 999,
                  overflow: 'hidden',
                  border: '1px solid var(--line)',
                  marginBottom: '.75rem',
                }}
                role="progressbar"
                aria-valuenow={playbackGen}
                aria-valuemin={0}
                aria-valuemax={result.history.length}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${(playbackGen / Math.max(1, result.history.length)) * 100}%`,
                    background: 'var(--brand)',
                    transition: 'width 80ms linear',
                  }}
                />
              </div>
              {currentGenPoint && (
                <p className="small muted" style={{ margin: 0 }}>
                  Gen {currentGenPoint.generation} Best Fitness: <code>{currentGenPoint.best_fitness.toFixed(6)}</code> ·
                  Mean Fitness: <code>{currentGenPoint.mean_fitness.toFixed(6)}</code> ·
                  Diversity: <code>{(currentGenPoint.diversity * 100).toFixed(0)}%</code>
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
            <Stat label="CPU Utilization" value={`${fmt(result.ga_metrics.cpu_utilization)}%`} sub="non-preemptive" />
          </div>

          <Card title="Best Chromosome & Decoded Execution Order">
            <div style={{ marginBottom: '.75rem' }}>
              <div className="small muted" style={{ marginBottom: '.35rem' }}>Best Chromosome (Priority Permutation)</div>
              <div className="row">
                {result.best_chromosome.map((pid, idx) => (
                  <span key={`${pid}-${idx}`} className="badge" style={{ fontFamily: 'var(--mono)' }}>
                    {idx + 1}. {pid}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="small muted" style={{ marginBottom: '.35rem' }}>Decoded CPU Execution Order</div>
              <div className="row">
                {result.decoded_order.map((pid, idx) => (
                  <span key={`dec-${pid}-${idx}`} className="badge sample" style={{ fontFamily: 'var(--mono)' }}>
                    {pid}
                  </span>
                ))}
              </div>
            </div>
          </Card>

          <div className="grid g2">
            <Card title="Best Fitness vs Generation">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} width={72} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="best_fitness"
                    name="Best Fitness"
                    stroke="#15803D"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Card>

            <Card title="Mean Fitness vs Generation">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={visibleHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="generation" />
                  <YAxis domain={['auto', 'auto']} width={72} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="mean_fitness"
                    name="Mean Fitness"
                    stroke="#2563EB"
                    strokeWidth={2.5}
                    strokeDasharray="5 3"
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card title="Optimized Gantt Chart">
            <div className="tabs">
              {COMP_ALGS.map(a => (
                <button
                  key={a}
                  className={`tab ${compGanttAlg === a ? 'on' : ''}`}
                  onClick={() => setCompGanttAlg(a)}
                >
                  {COMP_LABEL[a]}
                </button>
              ))}
            </div>
            <Gantt
              timeline={result.comparison_timelines[compGanttAlg]}
              pids={pids}
              title={`${COMP_LABEL[compGanttAlg]} Schedule`}
            />
          </Card>

          <Card title="Scheduling Algorithm Comparison (Same Dataset)">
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
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th className="num">Avg Waiting</th>
                    <th className="num">Avg Turnaround</th>
                    <th className="num">Makespan</th>
                    <th className="num">CPU Utilization %</th>
                  </tr>
                </thead>
                <tbody>
                  {COMP_ALGS.map(a => {
                    const m = result.comparison_metrics[a]
                    return (
                      <tr key={a}>
                        <td><b>{COMP_LABEL[a]}</b></td>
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
            {bestWaitAlgo && (
              <p className="muted small" style={{ marginTop: '.75rem', marginBottom: 0 }}>
                On this dataset (seed {String(result.config.seed)}), the lowest average waiting time was achieved by{' '}
                <b>{COMP_LABEL[bestWaitAlgo]}</b> ({fmt(result.comparison_metrics[bestWaitAlgo].avg_waiting)} time units).
                Because GA is a stochastic metaheuristic, results vary across random seeds and workloads, and CPU utilization remains identical when the observation interval and total busy time are unchanged.
              </p>
            )}
          </Card>

          <Card title="GA-Optimized Process Schedule Table">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th className="num">Order</th>
                    <th>PID</th>
                    <th className="num">Arrival</th>
                    <th className="num">Burst</th>
                    <th className="num">Importance</th>
                    <th className="num">Start</th>
                    <th className="num">Completion</th>
                    <th className="num">Waiting</th>
                    <th className="num">Turnaround</th>
                  </tr>
                </thead>
                <tbody>
                  {result.ga_results.map(r => (
                    <tr key={r.pid}>
                      <td className="num">{r.exec_order}</td>
                      <td><b>{r.pid}</b></td>
                      <td className="num">{fmt(r.arrival)}</td>
                      <td className="num">{fmt(r.burst)}</td>
                      <td className="num">{fmt(r.importance)}</td>
                      <td className="num">{fmt(r.start)}</td>
                      <td className="num">{fmt(r.completion)}</td>
                      <td className="num">{fmt(r.waiting)}</td>
                      <td className="num">{fmt(r.turnaround)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card title="Saved GA Optimization Runs">
        {!savedRuns.data || savedRuns.data.length === 0 ? (
          <Empty text="No GA optimization runs saved yet. Configure parameters above and click Start Optimization." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  <th>Dataset</th>
                  <th className="num">Pop</th>
                  <th className="num">Gen</th>
                  <th className="num">Seed</th>
                  <th className="num">Best Fitness</th>
                  <th className="num">Avg Wait</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedRuns.data.map(run => (
                  <tr key={run.id}>
                    <td className="num">#{run.id}</td>
                    <td>{run.name}</td>
                    <td><span className="badge">{run.dataset_source} ({run.process_count})</span></td>
                    <td className="num">{String(run.config.population_size ?? '—')}</td>
                    <td className="num">{String(run.config.generations ?? '—')}</td>
                    <td className="num">{String(run.config.seed ?? '—')}</td>
                    <td className="num">{run.best_fitness.toFixed(6)}</td>
                    <td className="num">{fmt(run.ga_metrics.avg_waiting)}</td>
                    <td>
                      <div className="row">
                        <button className="btn sm" onClick={() => loadRun(run.id)}>View</button>
                        <button className="btn sm danger" aria-label={`Delete GA run ${run.id}`} onClick={() => deleteRun(run.id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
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
