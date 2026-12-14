import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { FileJson, FileSpreadsheet } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { nexusStore } from '../nexus/context'
import Gantt from '../components/Gantt'
import { Card, Empty, ErrorBox, fmt, Loading, PageHead, Stat } from '../components/ui'
import { ALGO_LABEL, type Algo, type ResultRow } from '../types'

export function useLatestId() {
  const { data, loading } = useFetch(api.runs)
  return { id: data?.[0]?.id, loading, empty: !loading && !data?.length }
}

export default function Results() {
  const { id } = useParams()
  const latest = useLatestId()
  if (!id) {
    if (latest.loading) return <Loading />
    if (latest.empty) return <><PageHead title="Simulation Results" /><Empty text="No simulations yet."><Link className="btn primary" to="/run">Run a simulation</Link></Empty></>
    return <Navigate to={`/results/${latest.id}`} replace />
  }
  return <ResultsView key={id} id={Number(id)} />
}

function ResultsView({ id }: { id: number }) {
  const run = useFetch(() => api.run_detail(id), [id])
  const [algo, setAlgo] = useState<Algo | null>(null)
  const a = algo ?? run.data?.selected_algorithm ?? 'fuzzy'
  const res = useFetch(() => api.results(id, a), [id, a])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ k: keyof ResultRow; dir: 1 | -1 }>({ k: 'exec_order', dir: 1 })
  useEffect(() => {
    nexusStore.setPage({ page: 'results', title: `Simulation #${id} Results`, params: { run_id: id, algorithm: a } })
  }, [id, a])
  const rows = useMemo(() => (res.data?.results ?? []).filter(r => r.pid.toLowerCase().includes(q.toLowerCase()))
    .sort((x, y) => (x[sort.k] > y[sort.k] ? 1 : x[sort.k] < y[sort.k] ? -1 : 0) * sort.dir), [res.data, q, sort])
  if (run.loading) return <Loading />
  if (run.error || !run.data) return <ErrorBox error={run.error ?? 'Simulation not found (it may have been deleted).'} />
  const pids = run.data.dataset.map(p => p.pid)
  const m = res.data?.metrics
  const th = (k: keyof ResultRow, label: string) => <th scope="col" className="num" aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}><button className="sort" onClick={() => setSort(s => ({ k, dir: s.k === k ? (-s.dir as 1 | -1) : 1 }))}>{label}{sort.k === k ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button></th>
  return (
    <>
      <PageHead title={`Results — ${run.data.name}`} sub={`Simulation #${id} · ${run.data.process_count} processes · ${new Date(run.data.created_at).toLocaleString()}`}>
        <a className="btn" href={api.url(`/simulations/${id}/export.csv?algorithm=${a}`)}><FileSpreadsheet size={16} /> CSV</a>
        <a className="btn" href={api.url(`/simulations/${id}/export.json`)}><FileJson size={16} /> JSON</a>
        <Link className="btn" to={`/compare/${id}`}>Compare →</Link>
      </PageHead>
      <div className="tabs">{(Object.keys(ALGO_LABEL) as Algo[]).map(x => <button key={x} className={`tab ${a === x ? 'on' : ''}`} onClick={() => setAlgo(x)}>{ALGO_LABEL[x]}{x === run.data!.selected_algorithm ? ' ★' : ''}</button>)}</div>
      {res.loading && <Loading />}{res.error && <ErrorBox error={res.error} retry={res.reload} />}
      {res.data && m && <>
        <div className="grid g5" style={{ marginBottom: '1rem' }}>
          <Stat label="Avg waiting" value={fmt(m.avg_waiting)} /><Stat label="Avg turnaround" value={fmt(m.avg_turnaround)} /><Stat label="Avg response" value={fmt(m.avg_response)} />
          <Stat label="CPU utilization" value={`${fmt(m.cpu_utilization)}%`} sub="busy / (first arrival → last completion)" /><Stat label="Throughput" value={fmt(m.throughput, 4)} sub="processes per time unit" /></div>
        <Card title="Execution order"><p>{res.data.results.slice().sort((x, y) => x.exec_order - y.exec_order).map(r => r.pid).join('  →  ')}</p></Card>
        <Card title="Gantt chart"><Gantt timeline={res.data.timeline} pids={pids} title={res.data.label} /></Card>
        {a !== 'fcfs' && <Card title={a === 'fuzzy' ? 'Fuzzy priority score at the moment of selection' : 'Conventional priority (round(importance))'}>
          <ResponsiveContainer width="100%" height={250}><BarChart data={res.data.results.slice().sort((x, y) => x.exec_order - y.exec_order)}>
            <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="pid" height={52} label={{ value: 'Process (execution order)', position: 'insideBottom', offset: 0 }} /><YAxis label={{ value: 'score', angle: -90, position: 'insideLeft' }} /><Tooltip /><Bar dataKey="priority_score" name="Score" fill="#2563EB"><LabelList dataKey="priority_score" position="top" formatter={(v: unknown) => Number(v).toFixed(1)} fontSize={11} /></Bar></BarChart></ResponsiveContainer></Card>}
        <Card title="Detailed results" right={<input style={{ width: 180 }} placeholder="Filter by process ID" value={q} onChange={e => setQ(e.target.value)} aria-label="Filter by process ID" />}>
          <div className="table-wrap"><table><thead><tr>{th('exec_order', 'Order')}<th>ID</th>{th('arrival', 'Arrival')}{th('burst', 'Burst')}{th('importance', 'Imp.')}{th('decision_waiting', 'Wait@decision')}{th('priority_score', 'Score')}{th('start', 'Start')}{th('completion', 'End')}{th('waiting', 'Waiting')}{th('turnaround', 'Turnaround')}{th('response', 'Response')}</tr></thead>
            <tbody>{rows.map(r => <tr key={r.pid}><td className="num">{r.exec_order}</td><td><b>{r.pid}</b></td><td className="num">{r.arrival}</td><td className="num">{r.burst}</td><td className="num">{r.importance}</td><td className="num">{r.decision_waiting}</td><td className="num">{fmt(r.priority_score)}</td><td className="num">{r.start}</td><td className="num">{r.completion}</td><td className="num">{r.waiting}</td><td className="num">{r.turnaround}</td><td className="num">{r.response}</td></tr>)}</tbody></table></div>
          <p className="muted small">Wait@decision is the waiting time given to the fuzzy system when the process was selected; it equals the final waiting time for non-preemptive scheduling and is shown separately only to document the input used.</p>
        </Card></>}
    </>
  )
}
