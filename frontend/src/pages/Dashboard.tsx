import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Play, Table2 } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { Card, Empty, ErrorBox, fmt, Loading, PageHead, Stat } from '../components/ui'
import { ALGO_LABEL } from '../types'

export default function Dashboard() {
  const { data, error, loading, reload } = useFetch(api.dashboard)
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox error={error ?? 'No data'} retry={reload} />
  const chart = data.recent.map(r => ({ name: `#${r.id}`, Waiting: r.avg_waiting, Turnaround: r.avg_turnaround, Response: r.avg_response }))
  return (
    <>
      <PageHead title="Dashboard" sub="Live overview computed from the backend database">
        <Link className="btn" to="/processes"><Table2 size={16} /> Manage processes</Link>
        <Link className="btn primary" to="/run"><Play size={16} /> Run simulation</Link>
      </PageHead>
      <div className="grid g5" style={{ marginBottom: '1rem' }}>
        <Stat label="Processes" value={data.total_processes} />
        <Stat label="Simulations" value={data.simulations} />
        <Stat label="Avg waiting" value={fmt(data.avg_waiting)} sub="mean over saved runs" />
        <Stat label="Avg turnaround" value={fmt(data.avg_turnaround)} sub="mean over saved runs" />
        <Stat label="Avg response" value={fmt(data.avg_response)} sub="mean over saved runs" />
      </div>
      <div className="grid g2">
        <Card title="Recent simulations (selected algorithm)">
          {chart.length === 0 ? <Empty text="No simulations yet.">{<Link className="btn primary" to="/run">Run your first simulation</Link>}</Empty> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chart}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" height={52} label={{ value: 'Simulation', position: 'insideBottom', offset: 0 }} /><YAxis label={{ value: 'time units', angle: -90, position: 'insideLeft' }} /><Tooltip /><Legend />
                <Bar dataKey="Waiting" fill="#2563EB" /><Bar dataKey="Turnaround" fill="#D97706" /><Bar dataKey="Response" fill="#475569" /></BarChart>
            </ResponsiveContainer>)}
        </Card>
        <Card title="Latest simulation">
          {!data.latest ? <Empty text="Nothing has been run yet." /> : (
            <div>
              <p><b>{data.latest.name}</b> <span className="badge">{data.latest.status}</span></p>
              <p className="muted">Algorithm: {ALGO_LABEL[data.latest.selected_algorithm]} · {data.latest.process_count} processes · {new Date(data.latest.created_at).toLocaleString()}</p>
              <div className="row"><Link className="btn" to={`/results/${data.latest.id}`}>Results</Link><Link className="btn" to={`/compare/${data.latest.id}`}>Comparison</Link></div>
            </div>)}
        </Card>
      </div>
    </>
  )
}
