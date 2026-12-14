import { useEffect } from 'react'
import { Cpu } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { nexusStore } from '../nexus/context'
import { Card, ErrorBox, Loading } from '../components/ui'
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
  useEffect(() => {
    nexusStore.setPage({
      page: 'fuzzy',
      title: 'Mamdani Fuzzy Logic Laboratory',
      params: { rules: 9, implication: 'min', aggregation: 'max', defuzzification: 'centroid' },
    })
  }, [])
  if (loading) return <Loading />
  if (error || !data) return <ErrorBox error={error ?? 'No data'} retry={reload} />
  const mf = data.membership_functions
  const vars: [FuzzyVar, string][] = [[mf.waiting, 'Waiting time (time units)'], [mf.importance, 'Importance (0–10)'], [mf.priority, 'Priority score (0–100)']]
  return (
    <>
      <section className="algo-hero fuzzy">
        <div>
          <div className="algo-kicker"><Cpu size={13} /> MAMDANI FUZZY INFERENCE SYSTEM</div>
          <h1>Fuzzy Logic Scheduling Laboratory</h1>
          <p className="muted" style={{ margin: '0.45rem 0 0.7rem', maxWidth: '64ch' }}>
            Evaluates dynamic <code>waiting_time ∈ [0, 100]</code> and <code>importance ∈ [0, 10]</code> across{' '}
            <strong>9 monotone IF–THEN rules</strong> at every scheduling clock tick to prevent starvation via aging.
          </p>
          <div className="lab-pipeline">
            <span className="pipe-step">1. Fuzzify Inputs</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">2. 9 Rules (AND = min)</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">3. Aggregate (max)</span>
            <span className="pipe-arrow">→</span>
            <span className="pipe-step">4. Centroid (0.5 step)</span>
          </div>
        </div>
        <div className="card" style={{ marginBottom: 0, background: 'rgba(6, 10, 20, 0.55)' }}>
          <strong className="small">Active Backend Configuration</strong>
          <p className="small muted" style={{ margin: '0.45rem 0 0' }}>{data.note}</p>
        </div>
      </section>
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
