import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FileJson, FileText, FileSpreadsheet, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { Card, Empty, ErrorBox, fmt, Loading, PageHead, useToast } from '../components/ui'
import { ALGO_LABEL, type Algo } from '../types'

export default function HistoryPage() {
  const { data, error, loading, reload } = useFetch(api.runs)
  const toast = useToast()
  const [sel, setSel] = useState<number[]>([])
  const [student, setStudent] = useState({ name: '', id: '' })
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox error={error ?? 'No data'} retry={reload} />
  const qs = new URLSearchParams(); if (student.name) qs.set('student_name', student.name); if (student.id) qs.set('student_id', student.id)
  const q = qs.toString() ? `?${qs}` : ''
  const del = async (id: number) => { if (!confirm(`Delete simulation #${id}?`)) return; try { await api.deleteRun(id); toast('ok', 'Simulation deleted'); setSel(s => s.filter(x => x !== id)); reload() } catch (e) { toast('err', (e as Error).message) } }
  const picked = data.filter(r => sel.includes(r.id))
  return (
    <>
      <PageHead title="History & Reports" sub="Saved simulation runs stored in SQLite" />
      <Card title="Report details (cover page)"><div className="grid g2"><label>Student name<input value={student.name} onChange={e => setStudent({ ...student, name: e.target.value })} placeholder="[INSERT STUDENT NAME]" /></label>
        <label>Student ID<input value={student.id} onChange={e => setStudent({ ...student, id: e.target.value })} placeholder="[INSERT STUDENT ID]" /></label></div>
        <p className="muted small">Leave empty to keep the editable placeholders (or set STUDENT_NAME / STUDENT_ID in backend/.env).</p></Card>
      <Card title={`Saved runs (${data.length})`}>
        {!data.length ? <Empty text="No saved simulations."><Link className="btn primary" to="/run">Run one</Link></Empty> : (
          <div className="table-wrap"><table><thead><tr><th /><th>#</th><th>Name</th><th>Algorithm</th><th className="num">Procs</th><th className="num">Avg wait</th><th>Date</th><th>Actions</th></tr></thead><tbody>
            {data.map(r => <tr key={r.id}><td><input type="checkbox" style={{ width: 'auto' }} aria-label={`Select run ${r.id}`} checked={sel.includes(r.id)} onChange={e => setSel(s => e.target.checked ? [...s, r.id] : s.filter(x => x !== r.id))} /></td>
              <td>{r.id}</td><td>{r.name}</td><td>{ALGO_LABEL[r.selected_algorithm]}</td><td className="num">{r.process_count}</td><td className="num">{fmt(r.metrics[r.selected_algorithm].avg_waiting)}</td><td>{new Date(r.created_at).toLocaleString()}</td>
              <td className="row"><Link className="btn sm" to={`/results/${r.id}`}>View</Link>
                <a className="btn sm" title="CSV" href={api.url(`/simulations/${r.id}/export.csv`)}><FileSpreadsheet size={14} /></a><a className="btn sm" title="JSON" href={api.url(`/simulations/${r.id}/export.json`)}><FileJson size={14} /></a>
                <a className="btn sm" href={api.url(`/simulations/${r.id}/report.pdf${q}`)}><FileText size={14} /> PDF</a><a className="btn sm" href={api.url(`/simulations/${r.id}/report.docx${q}`)}>DOCX</a>
                <button className="btn sm danger" aria-label={`Delete ${r.id}`} onClick={() => del(r.id)}><Trash2 size={14} /></button></td></tr>)}</tbody></table></div>)}
      </Card>
      {picked.length >= 2 && <Card title="Compare selected runs">
        <div className="table-wrap"><table><thead><tr><th>Run</th><th>Algorithm</th><th className="num">Avg wait</th><th className="num">Avg TAT</th><th className="num">Avg resp.</th><th className="num">Util %</th><th className="num">Throughput</th></tr></thead><tbody>
          {picked.flatMap(r => (Object.keys(ALGO_LABEL) as Algo[]).map(a => <tr key={`${r.id}${a}`}><td>#{r.id} {r.name}</td><td>{ALGO_LABEL[a]}</td><td className="num">{fmt(r.metrics[a].avg_waiting)}</td><td className="num">{fmt(r.metrics[a].avg_turnaround)}</td><td className="num">{fmt(r.metrics[a].avg_response)}</td><td className="num">{fmt(r.metrics[a].cpu_utilization)}</td><td className="num">{fmt(r.metrics[a].throughput, 4)}</td></tr>))}</tbody></table></div></Card>}
    </>
  )
}
