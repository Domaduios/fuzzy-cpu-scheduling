import { useMemo, useState } from 'react'
import { Loader2, Play, Trash2 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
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
import type { GAObjective, OptAlgo, OptimizationCompareResp } from '../types'

const OPT_ALGS: OptAlgo[] = ['ga', 'pso', 'aco']
const OPT_LABEL: Record<OptAlgo, string> = {
  ga: 'Genetic Algorithm (GA)',
  pso: 'Particle Swarm (PSO)',
  aco: 'Ant Colony (ACO)',
}
const OPT_COLOR: Record<OptAlgo, string> = {
  ga: '#15803D',
  pso: '#7C3AED',
  aco: '#0F766E',
}

export default function OptimizeCompare() {
  const procs = useFetch(api.processes)
  const historyRuns = useFetch(() => api.optRuns())
  const toast = useToast()

  const [dataset, setDataset] = useState<'current' | 'sample'>('sample')
  const [objective, setObjective] = useState<GAObjective>('avg_waiting')
  const [populationSize, setPopulationSize] = useState(40)
  const [iterations, setIterations] = useState(60)
  const [seed, setSeed] = useState(42)

  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [data, setData] = useState<OptimizationCompareResp | null>(null)
  const [ganttAlg, setGanttAlg] = useState<OptAlgo>('ga')

  const processCount = dataset === 'sample' ? 12 : procs.data?.length ?? 0

  const runComparison = async () => {
    setBusy(true)
    setErr(null)
    try {
      const res = await api.compareOptimizers({
        dataset,
        objective,
        population_size: populationSize,
        iterations,
        seed,
      })
      setData(res)
      toast('ok', 'GA vs PSO vs ACO comparison completed')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const deleteRun = async (id: number) => {
    try {
      await api.deleteOptRun(id)
      historyRuns.reload()
      toast('ok', `Deleted optimization run #${id}`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const convergenceSeries = useMemo(() => {
    if (!data) return []
    const len = Math.max(data.ga.history.length, data.pso.history.length, data.aco.history.length)
    const rows = []
    for (let i = 0; i < len; i++) {
      rows.push({
        iter: i + 1,
        GA: data.ga.history[i]?.best_fitness ?? null,
        PSO: data.pso.history[i]?.best_fitness ?? null,
        ACO: data.aco.history[i]?.best_fitness ?? null,
      })
    }
    return rows
  }, [data])

  const allSixSeries = useMemo(() => {
    if (!data) return []
    return [
      { name: 'FCFS', avg_waiting: data.baselines.fcfs.avg_waiting, fill: '#475569' },
      { name: 'Priority', avg_waiting: data.baselines.priority.avg_waiting, fill: '#D97706' },
      { name: 'Fuzzy', avg_waiting: data.baselines.fuzzy.avg_waiting, fill: '#2563EB' },
      { name: 'GA', avg_waiting: data.ga.metrics.avg_waiting, fill: OPT_COLOR.ga },
      { name: 'PSO', avg_waiting: data.pso.metrics.avg_waiting, fill: OPT_COLOR.pso },
      { name: 'ACO', avg_waiting: data.aco.metrics.avg_waiting, fill: OPT_COLOR.aco },
    ]
  }, [data])

  const runtimeSeries = useMemo(() => {
    if (!data) return []
    return OPT_ALGS.map(a => ({
      name: a.toUpperCase(),
      runtime_ms: Number(data[a].runtime_ms.toFixed(2)),
      fill: OPT_COLOR[a],
    }))
  }, [data])

  const pids = useMemo(() => {
    if (!data) return []
    return data.ga.decoded_order
  }, [data])

  return (
    <>
      <PageHead
        title="GA vs PSO vs ACO Comparison"
        sub="Fair side-by-side comparison on the identical process dataset, objective function, budget, and random seed"
      />

      {err && <ErrorBox error={err} />}

      <Card title="Unified Experiment Configuration">
        <div className="form-grid">
          <label>
            Dataset
            <select value={dataset} onChange={e => setDataset(e.target.value as 'current' | 'sample')}>
              <option value="sample">Sample dataset (12 processes)</option>
              <option value="current">Current processes ({procs.data?.length ?? '…'})</option>
            </select>
          </label>
          <label>
            Objective Function
            <select value={objective} onChange={e => setObjective(e.target.value as GAObjective)}>
              <option value="avg_waiting">Minimize Avg Waiting Time</option>
              <option value="avg_turnaround">Minimize Avg Turnaround Time</option>
              <option value="makespan">Minimize Makespan</option>
            </select>
          </label>
          <label>
            Pop / Swarm / Ants Size
            <input type="number" min={4} max={200} value={populationSize} onChange={e => setPopulationSize(Number(e.target.value))} />
          </label>
          <label>
            Generations / Iterations
            <input type="number" min={1} max={300} value={iterations} onChange={e => setIterations(Number(e.target.value))} />
          </label>
          <label>
            Random Seed
            <input type="number" min={0} step={1} value={seed} onChange={e => setSeed(Number(e.target.value))} />
          </label>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            <button className="btn primary lg" disabled={busy || processCount === 0} onClick={runComparison}>
              {busy ? <><Loader2 className="spin" size={18} /> Running All 3…</> : <><Play size={18} /> Compare GA vs PSO vs ACO</>}
            </button>
          </div>
        </div>
      </Card>

      {data && (
        <>
          <div className="grid g3" style={{ marginBottom: '1rem' }}>
            {OPT_ALGS.map(a => (
              <Stat
                key={a}
                label={OPT_LABEL[a]}
                value={`${fmt(data[a].metrics.avg_waiting)} wait`}
                sub={`Fitness ${data[a].best_fitness.toFixed(6)} · ${fmt(data[a].runtime_ms, 1)} ms`}
              />
            ))}
          </div>

          <Card title="Convergence Comparison (Best Fitness vs Iteration)">
            <ResponsiveContainer width="100%" height={270}>
              <LineChart data={convergenceSeries}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="iter" />
                <YAxis domain={['auto', 'auto']} width={72} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="GA" stroke={OPT_COLOR.ga} strokeWidth={2.5} dot={false} />
                <Line type="monotone" dataKey="PSO" stroke={OPT_COLOR.pso} strokeWidth={2.5} strokeDasharray="6 3" dot={false} />
                <Line type="monotone" dataKey="ACO" stroke={OPT_COLOR.aco} strokeWidth={2.5} strokeDasharray="2 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </Card>

          <div className="grid g2">
            <Card title="Average Waiting Time (All 6 Methods)">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={allSixSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" interval={0} />
                  <YAxis width={60} />
                  <Tooltip />
                  <Bar dataKey="avg_waiting" name="Avg Waiting Time">
                    <LabelList dataKey="avg_waiting" position="top" fontSize={12} fill="var(--ink)" formatter={(v: unknown) => Number(v).toFixed(2)} />
                    {allSixSeries.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card title="Optimizer Runtime Comparison (ms)">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={runtimeSeries}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" interval={0} />
                  <YAxis width={60} />
                  <Tooltip />
                  <Bar dataKey="runtime_ms" name="Runtime (ms)">
                    <LabelList dataKey="runtime_ms" position="top" fontSize={12} fill="var(--ink)" formatter={(v: unknown) => `${Number(v).toFixed(1)} ms`} />
                    {runtimeSeries.map((d, i) => <Cell key={i} fill={d.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <Card title="Optimized Gantt Chart Comparison">
            <div className="tabs">
              {OPT_ALGS.map(a => (
                <button key={a} className={`tab ${ganttAlg === a ? 'on' : ''}`} onClick={() => setGanttAlg(a)}>
                  {OPT_LABEL[a]}
                </button>
              ))}
            </div>
            <Gantt timeline={data[ganttAlg].timeline} pids={pids} title={`${OPT_LABEL[ganttAlg]} Schedule`} />
          </Card>

          <Card title="Unified Comparison Summary Table">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Algorithm</th>
                    <th className="num">Avg Waiting</th>
                    <th className="num">Avg Turnaround</th>
                    <th className="num">Makespan</th>
                    <th className="num">CPU Util %</th>
                    <th className="num">Best Fitness</th>
                    <th className="num">Runtime (ms)</th>
                  </tr>
                </thead>
                <tbody>
                  {(['fcfs', 'priority', 'fuzzy'] as const).map(b => (
                    <tr key={b}>
                      <td>{b === 'fcfs' ? 'FCFS' : b === 'priority' ? 'Conventional Priority' : 'Mamdani Fuzzy'}</td>
                      <td className="num">{fmt(data.baselines[b].avg_waiting)}</td>
                      <td className="num">{fmt(data.baselines[b].avg_turnaround)}</td>
                      <td className="num">{fmt(data.baselines[b].makespan)}</td>
                      <td className="num">{fmt(data.baselines[b].cpu_utilization)}%</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                    </tr>
                  ))}
                  {OPT_ALGS.map(a => (
                    <tr key={a}>
                      <td><b>{OPT_LABEL[a]}</b></td>
                      <td className="num">{fmt(data[a].metrics.avg_waiting)}</td>
                      <td className="num">{fmt(data[a].metrics.avg_turnaround)}</td>
                      <td className="num">{fmt(data[a].metrics.makespan)}</td>
                      <td className="num">{fmt(data[a].metrics.cpu_utilization)}%</td>
                      <td className="num">{data[a].best_fitness.toFixed(6)}</td>
                      <td className="num">{fmt(data[a].runtime_ms, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card title="All Saved Optimization Experiments (GA, PSO, ACO)">
        {!historyRuns.data || historyRuns.data.length === 0 ? (
          <Empty text="No saved optimization runs yet. Run GA, PSO, or ACO to populate history." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Algorithm</th>
                  <th>Name</th>
                  <th>Dataset</th>
                  <th className="num">Best Fitness</th>
                  <th className="num">Avg Wait</th>
                  <th className="num">Runtime (ms)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {historyRuns.data.map(run => (
                  <tr key={run.id}>
                    <td className="num">#{run.id}</td>
                    <td><span className="badge">{(run.algorithm ?? 'ga').toUpperCase()}</span></td>
                    <td>{run.name}</td>
                    <td>{run.dataset_source} ({run.process_count})</td>
                    <td className="num">{run.best_fitness.toFixed(6)}</td>
                    <td className="num">{fmt(run.ga_metrics.avg_waiting)}</td>
                    <td className="num">{fmt(run.runtime_ms ?? 0, 2)}</td>
                    <td>
                      <button className="btn sm danger" aria-label={`Delete run ${run.id}`} onClick={() => deleteRun(run.id)}>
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
