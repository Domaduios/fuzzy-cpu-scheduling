import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Play } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { nexusStore } from '../nexus/context'
import { Card, ErrorBox, fmt, PageHead, useToast } from '../components/ui'
import { ALGO_LABEL, type Algo, type RunSummary } from '../types'

const DESC: Record<Algo, string> = {
  fuzzy: 'Recomputes a Mamdani fuzzy priority score from current waiting time and importance at every decision; highest score runs next.',
  priority: 'Static priority = round(importance) (0–10). A higher number means higher priority. Ties: earlier arrival, then process ID.',
  fcfs: 'Runs processes strictly in order of arrival time (ties by process ID).',
}

export default function RunSim() {
  const procs = useFetch(api.processes)
  const [algo, setAlgo] = useState<Algo>('fuzzy')
  const [dataset, setDataset] = useState<'current' | 'sample'>('current')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<RunSummary | null>(null)
  const toast = useToast()
  const count = dataset === 'sample' ? 12 : procs.data?.length ?? 0

  useEffect(() => {
    nexusStore.setPage({ page: 'run', title: 'Run Classical / Fuzzy Simulation', params: { algo, dataset, process_count: count } })
  }, [algo, dataset, count])

  const run = async () => {
    setBusy(true); setErr(null); setDone(null)
    nexusStore.recordRunStart(algo)
    try {
      const r = await api.run(algo, dataset, name)
      setDone(r)
      nexusStore.recordResult({
        algo: r.selected_algorithm,
        config: { dataset, process_count: count },
        avgWait: r.metrics[r.selected_algorithm].avg_waiting,
        avgTurnaround: r.metrics[r.selected_algorithm].avg_turnaround,
        makespan: r.metrics[r.selected_algorithm].makespan,
        baselines: {
          fcfs: r.metrics.fcfs?.avg_waiting,
          priority: r.metrics.priority?.avg_waiting,
          fuzzy: r.metrics.fuzzy?.avg_waiting,
        },
      })
      toast('ok', `Simulation #${r.id} completed and saved`)
    } catch (e) {
      const msg = (e as Error).message
      setErr(msg)
      nexusStore.recordError(msg)
    } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead title="Run Simulation" sub="All three algorithms are executed on the same data; the selected one is the primary result" />
      {err && <ErrorBox error={err} />}
      <div className="grid g2">
        <Card title="Configuration">
          <div className="grid">
            <label>Dataset<select value={dataset} onChange={e => setDataset(e.target.value as 'current' | 'sample')}>
              <option value="current">Current processes ({procs.data?.length ?? '…'})</option><option value="sample">Built-in sample dataset (12 demo processes)</option></select></label>
            <label>Scheduling algorithm<select value={algo} onChange={e => setAlgo(e.target.value as Algo)}>
              {(Object.keys(ALGO_LABEL) as Algo[]).map(a => <option key={a} value={a}>{ALGO_LABEL[a]}</option>)}</select></label>
            <label>Run name (optional)<input value={name} maxLength={100} onChange={e => setName(e.target.value)} placeholder="e.g. Baseline workload" /></label>
          </div>
          <p className="muted small">{DESC[algo]}</p>
        </Card>
        <Card title="Summary">
          <ul className="steps"><li>Dataset: <b>{dataset === 'sample' ? 'sample data' : 'current processes'}</b> — {count} processes</li>
            <li>Algorithm: <b>{ALGO_LABEL[algo]}</b></li><li>Inference: Mamdani · AND=min · aggregation=max · centroid</li>
            <li>CPU model: single CPU, non-preemptive</li></ul>
          <button className="btn primary lg" disabled={busy || count === 0} onClick={run}>{busy ? <><Loader2 className="spin" size={18} /> Running…</> : <><Play size={18} /> Run Simulation</>}</button>
          {count === 0 && <p className="ferr">No processes available. <Link to="/processes">Add some first</Link>.</p>}
        </Card>
      </div>
      {done && <Card title={`Simulation #${done.id} finished`}>
        <p>{ALGO_LABEL[done.selected_algorithm]}: avg waiting <b>{fmt(done.metrics[done.selected_algorithm].avg_waiting)}</b>, avg turnaround <b>{fmt(done.metrics[done.selected_algorithm].avg_turnaround)}</b>, utilization <b>{fmt(done.metrics[done.selected_algorithm].cpu_utilization)}%</b></p>
        <div className="row"><Link className="btn primary" to={`/results/${done.id}`}>View detailed results →</Link><Link className="btn" to={`/compare/${done.id}`}>Compare algorithms</Link></div></Card>}
    </>
  )
}
