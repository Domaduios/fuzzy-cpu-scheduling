import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { Card, Empty, ErrorBox, Loading, PageHead, useToast } from '../components/ui'
import type { ProcessIn } from '../types'

const blank = { pid: '', arrival: '0', burst: '1', importance: '5' }

function validate(f: typeof blank, existing: string[], editing: boolean): Record<string, string> {
  const e: Record<string, string> = {}
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(f.pid)) e.pid = 'Use 1–20 letters, digits, - or _'
  else if (!editing && existing.includes(f.pid)) e.pid = 'This process ID already exists'
  const a = Number(f.arrival), b = Number(f.burst), i = Number(f.importance)
  if (f.arrival === '' || isNaN(a) || a < 0) e.arrival = 'Arrival time must be ≥ 0'
  if (f.burst === '' || isNaN(b) || b <= 0) e.burst = 'Burst time must be > 0'
  if (f.importance === '' || isNaN(i) || i < 0 || i > 10) e.importance = 'Importance must be between 0 and 10'
  return e
}

export default function Processes() {
  const { data, error, loading, reload } = useFetch(api.processes)
  const toast = useToast()
  const [form, setForm] = useState(blank)
  const [editId, setEditId] = useState<number | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try { await fn(); toast('ok', ok); reload() } catch (e) { toast('err', (e as Error).message) } finally { setBusy(false) }
  }
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    const v = validate(form, (data ?? []).map(p => p.pid), editId !== null)
    setErrs(v); if (Object.keys(v).length) return
    const body: ProcessIn = { pid: form.pid, arrival: Number(form.arrival), burst: Number(form.burst), importance: Number(form.importance) }
    await act(() => (editId === null ? api.addProcess(body) : api.updateProcess(editId, body)), editId === null ? 'Process added' : 'Process updated')
    setForm(blank); setEditId(null)
  }
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })

  return (
    <>
      <PageHead title="Process Management" sub="Create the workload that the schedulers will run">
        <button className="btn" disabled={busy} onClick={() => act(api.loadSample, 'Sample dataset loaded (replaced current data)')}><Download size={16} /> Load sample dataset</button>
        <button className="btn" disabled={busy} onClick={() => file.current?.click()}><Upload size={16} /> Import CSV</button>
        <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; if (f) act(() => api.importCsv(f, false), 'CSV imported'); e.target.value = '' }} />
        <button className="btn danger" disabled={busy || !data?.length} onClick={() => setConfirmClear(true)}><Trash2 size={16} /> Clear all</button>
      </PageHead>
      <p className="muted small">CSV header: <code>pid,arrival,burst,importance</code> · max 500 rows · arrival ≥ 0, burst &gt; 0, importance 0–10.</p>
      {confirmClear && <div className="alert info" role="alertdialog">Delete all processes? Saved simulations are not affected.
        <button className="btn danger sm" onClick={() => { setConfirmClear(false); act(api.clearProcesses, 'All processes deleted') }}>Yes, delete</button>
        <button className="btn sm" onClick={() => setConfirmClear(false)}>Cancel</button></div>}
      <Card title={editId === null ? 'Add process' : 'Edit process'}>
        <form onSubmit={submit} noValidate>
          <div className="form-grid">
            {(['pid', 'arrival', 'burst', 'importance'] as const).map(k => (
              <label key={k}>{{ pid: 'Process ID', arrival: 'Arrival time', burst: 'Burst time', importance: 'Importance (0–10)' }[k]}
                <input value={form[k]} onChange={set(k)} type={k === 'pid' ? 'text' : 'number'} step="any" aria-invalid={!!errs[k]} />
                {errs[k] && <span className="ferr">{errs[k]}</span>}</label>))}
            <div className="row"><button className="btn primary" disabled={busy}>{editId === null ? <><Plus size={16} /> Add</> : 'Save'}</button>
              {editId !== null && <button type="button" className="btn" onClick={() => { setEditId(null); setForm(blank); setErrs({}) }}><X size={16} /> Cancel</button>}</div>
          </div>
        </form>
      </Card>
      <Card title={`Processes (${data?.length ?? 0})`} right={<Link className="btn primary sm" to="/run">Continue to simulation →</Link>}>
        {loading ? <Loading /> : error ? <ErrorBox error={error} retry={reload} /> : !data?.length ? <Empty text="No processes yet. Add one above or load the sample dataset." /> : (
          <div className="table-wrap"><table><thead><tr><th>ID</th><th className="num">Arrival</th><th className="num">Burst</th><th className="num">Importance</th><th>Source</th><th /></tr></thead>
            <tbody>{data.map(p => (
              <tr key={p.id}><td><b>{p.pid}</b></td><td className="num">{p.arrival}</td><td className="num">{p.burst}</td><td className="num">{p.importance}</td>
                <td>{p.is_sample ? <span className="badge sample">sample data</span> : <span className="badge">user</span>}</td>
                <td className="row"><button className="btn sm" aria-label={`Edit ${p.pid}`} onClick={() => { setEditId(p.id); setErrs({}); setForm({ pid: p.pid, arrival: String(p.arrival), burst: String(p.burst), importance: String(p.importance) }) }}><Pencil size={14} /></button>
                  <button className="btn sm danger" aria-label={`Delete ${p.pid}`} onClick={() => act(() => api.deleteProcess(p.id), 'Process deleted')}><Trash2 size={14} /></button></td></tr>))}</tbody></table></div>)}
      </Card>
    </>
  )
}
