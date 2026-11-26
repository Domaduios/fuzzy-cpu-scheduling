import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import Gantt from '../components/Gantt'
import { Card, Empty, ErrorBox, fmt, Loading, PageHead } from '../components/ui'
import { useLatestId } from './Results'
import { ALGO_LABEL, type Algo } from '../types'

const ALGS: Algo[] = ['fuzzy', 'priority', 'fcfs']
const SHORT: Record<Algo, string> = { fuzzy: 'Fuzzy', priority: 'Priority', fcfs: 'FCFS' }
const COL: Record<Algo, string> = { fuzzy: '#2563EB', priority: '#D97706', fcfs: '#475569' }

export default function Comparison() {
  const { id } = useParams(); const latest = useLatestId()
  if (!id) {
    if (latest.loading) return <Loading />
    if (latest.empty) return <><PageHead title="Performance Comparison" /><Empty text="Run a simulation first."><Link className="btn primary" to="/run">Run a simulation</Link></Empty></>
    return <Navigate to={`/compare/${latest.id}`} replace />
  }
  return <View key={id} id={Number(id)} />
}

function View({ id }: { id: number }) {
  const { data, error, loading, reload } = useFetch(() => api.comparison(id), [id])
  const run = useFetch(() => api.run_detail(id), [id])
  const [g, setG] = useState<Algo>('fuzzy')
  if (loading || run.loading) return <Loading />
  if (error || !data || !run.data) return <ErrorBox error={error ?? run.error ?? 'Not found'} retry={reload} />
  const pids = run.data.dataset.map(p => p.pid)
  const series = (k: 'avg_waiting' | 'avg_turnaround' | 'avg_response' | 'cpu_utilization' | 'throughput') => ALGS.map(a => ({ name: SHORT[a], value: Number(data.metrics[a][k].toFixed(4)), fill: COL[a] }))
  const Chart = ({ title, k, unit }: { title: string; k: Parameters<typeof series>[0]; unit: string }) => (
    <Card title={title}><ResponsiveContainer width="100%" height={230}><BarChart data={series(k)}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" interval={0} /><YAxis width={72} label={{ value: unit, angle: -90, position: "insideLeft", offset: 4 }} /><Tooltip /><Bar dataKey="value" name={title}><LabelList dataKey="value" position="top" fontSize={12} fill="var(--ink)" formatter={(v: unknown) => Number(v).toFixed(k === 'throughput' ? 4 : 2)} />{series(k).map((d, i) => <Cell key={i} fill={d.fill} />)}</Bar></BarChart></ResponsiveContainer></Card>)
  const best = (k: 'avg_waiting' | 'avg_turnaround' | 'avg_response') => { const v = Math.min(...ALGS.map(a => data.metrics[a][k])); return ALGS.filter(a => data.metrics[a][k] === v).map(a => ALGO_LABEL[a]).join(' and ') }
  const fz = data.metrics.fuzzy, pr = data.metrics.priority, fc = data.metrics.fcfs
  return (
    <>
      <PageHead title="Performance Comparison" sub={`Simulation #${id} — ${data.name}. Identical arrival and burst times for all algorithms.`}><Link className="btn" to={`/results/${id}`}>Detailed results</Link></PageHead>
      <div className="grid g3"><Chart title="Average waiting time" k="avg_waiting" unit="time units" /><Chart title="Average turnaround time" k="avg_turnaround" unit="time units" /><Chart title="Average response time" k="avg_response" unit="time units" /></div>
      <div className="grid g2"><Chart title="CPU utilization" k="cpu_utilization" unit="%" /><Chart title="Throughput" k="throughput" unit="per time unit" /></div>
      <Card title="Gantt chart">
        <div className="tabs">{ALGS.map(a => <button key={a} className={`tab ${g === a ? 'on' : ''}`} onClick={() => setG(a)}>{ALGO_LABEL[a]}</button>)}</div>
        <Gantt timeline={data.timelines[g]} pids={pids} title={ALGO_LABEL[g]} /></Card>
      <Card title="Observed results">
        <div className="table-wrap"><table><thead><tr><th>Algorithm</th><th className="num">Avg wait</th><th className="num">Avg TAT</th><th className="num">Avg resp.</th><th className="num">Util %</th><th className="num">Throughput</th></tr></thead>
          <tbody>{ALGS.map(a => <tr key={a}><td>{ALGO_LABEL[a]}</td><td className="num">{fmt(data.metrics[a].avg_waiting)}</td><td className="num">{fmt(data.metrics[a].avg_turnaround)}</td><td className="num">{fmt(data.metrics[a].avg_response)}</td><td className="num">{fmt(data.metrics[a].cpu_utilization)}</td><td className="num">{fmt(data.metrics[a].throughput, 4)}</td></tr>)}</tbody></table></div>
        <p>On this workload the lowest average waiting time was achieved by <b>{best('avg_waiting')}</b> ({fmt(Math.min(fz.avg_waiting, pr.avg_waiting, fc.avg_waiting))}), the lowest turnaround by <b>{best('avg_turnaround')}</b>, and the lowest response time by <b>{best('avg_response')}</b>.</p>
        <p className="muted">CPU utilization and throughput are identical in non-preemptive scheduling when the same jobs run, because total busy time and the observation interval do not depend on the order (the interval ends when the last job completes; small differences can arise only from idle gaps). Fuzzy scheduling is <b>not</b> always better: it blends importance with aging to reduce starvation, which may increase or decrease the mean waiting time depending on burst lengths, arrival pattern and importance values. Results from a single dataset should not be generalised.</p>
      </Card>
    </>
  )
}
