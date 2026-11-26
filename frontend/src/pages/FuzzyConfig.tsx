import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { Card, ErrorBox, Loading, PageHead } from '../components/ui'
import type { FuzzyVar } from '../types'

export const COLORS = ['#2563EB', '#D97706', '#059669', '#DB2777', '#7C3AED']
export const DASHES = ['0', '8 4', '2 3', '12 4 2 4', '5 2']

export function MFChart({ v, unit }: { v: FuzzyVar; unit: string }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <LineChart data={v.curve} margin={{ left: 0, right: 10, bottom: 14 }}>
        <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="x" type="number" domain={v.range} height={52} label={{ value: unit, position: 'insideBottom', offset: 0 }} />
        <YAxis domain={[0, 1]} label={{ value: 'membership', angle: -90, position: 'insideLeft' }} /><Tooltip /><Legend verticalAlign="top" itemSorter={null} />
        {Object.keys(v.sets).map((k, i) => <Line key={k} type="linear" dataKey={k} stroke={COLORS[i % 5]} strokeDasharray={DASHES[i % 5]} dot={false} strokeWidth={2.5} />)}
      </LineChart>
    </ResponsiveContainer>)
}

export default function FuzzyConfig() {
  const { data, error, loading, reload } = useFetch(api.fuzzyConfig)
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox error={error ?? 'No data'} retry={reload} />
  const mf = data.membership_functions
  const vars: [FuzzyVar, string][] = [[mf.waiting, 'Waiting time (time units)'], [mf.importance, 'Importance (0–10)'], [mf.priority, 'Priority score (0–100)']]
  return (
    <>
      <PageHead title="Fuzzy System Configuration" sub="Inputs, membership functions, rules and inference settings" />
      <div className="alert info">Read-only view: {data.note} Nothing here is shown as "saved" because the UI does not change the backend configuration.</div>
      <div className="grid g2">
        {vars.slice(0, 2).map(([v, u]) => <Card key={v.name} title={`${v.name} (${v.range[0]}–${v.range[1]})`}><MFChart v={v} unit={u} /></Card>)}
      </div>
      <Card title={`Output: ${mf.priority.name} (0–100)`}><MFChart v={mf.priority} unit="Priority score (0–100)" /></Card>
      <Card title="Membership function parameters">
        <div className="table-wrap"><table><thead><tr><th>Variable</th><th>Set</th><th>Type</th><th>Parameters</th></tr></thead><tbody>
          {vars.flatMap(([v]) => Object.entries(v.sets).map(([k, p]) => <tr key={v.name + k}><td>{v.name}</td><td>{k}</td><td>{v.types[k]}</td><td>{p.join(', ')}</td></tr>))}</tbody></table></div>
      </Card>
      <Card title="Rule base (9 IF–THEN rules)">
        <div className="table-wrap"><table><thead><tr><th>#</th><th>IF waiting is</th><th>AND importance is</th><th>THEN priority is</th></tr></thead><tbody>
          {data.rules.map(r => <tr key={r.id}><td>{r.id}</td><td>{r.waiting}</td><td>{r.importance}</td><td><b>{r.priority}</b></td></tr>)}</tbody></table></div>
      </Card>
      <Card title="Inference settings">
        <div className="table-wrap"><table><tbody>{Object.entries(data.settings).map(([k, v]) => <tr key={k}><th>{k.replace(/_/g, ' ')}</th><td>{String(v)}</td></tr>)}</tbody></table></div>
      </Card>
    </>
  )
}
