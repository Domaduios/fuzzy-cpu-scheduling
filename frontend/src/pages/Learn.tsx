import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { useFetch } from '../hooks/useFetch'
import { Card, ErrorBox, fmt, Loading, PageHead } from '../components/ui'
import { MFChart } from './FuzzyConfig'
import type { InferResp } from '../types'

export default function Learn() {
  const cfg = useFetch(api.fuzzyConfig)
  const [w, setW] = useState(60); const [imp, setImp] = useState(7)
  const [inf, setInf] = useState<InferResp | null>(null); const [err, setErr] = useState<string | null>(null)
  useEffect(() => { const t = setTimeout(() => api.infer(w, imp).then(setInf).catch(e => setErr((e as Error).message)), 150); return () => clearTimeout(t) }, [w, imp])
  if (cfg.loading) return <Loading />
  if (cfg.error || !cfg.data) return <ErrorBox error={cfg.error ?? 'No data'} retry={cfg.reload} />
  const mf = cfg.data.membership_functions
  return (
    <>
      <PageHead title="Fuzzy Logic Learning" sub="How the scheduler turns waiting time and importance into a priority decision" />
      <Card title="1. Problem definition"><p>On one CPU, several ready processes compete. FCFS ignores importance; static priority can starve unimportant jobs. We want one score that rewards both <b>importance</b> and <b>time already spent waiting</b>, expressed in human-readable rules.</p></Card>
      <Card title="2. Input and output variables"><ul><li><b>Waiting time</b> (0–100 time units): Short / Medium / Long</li><li><b>Importance</b> (0–10): Low / Medium / High</li><li><b>Priority score</b> (0–100): Very Low … Very High</li></ul></Card>
      <div className="grid g2">
        <Card title="3–4. Fuzzification & membership functions (waiting)"><MFChart v={mf.waiting} unit="Waiting time" /><p className="muted small">A crisp value such as 50 is converted into degrees of membership in each set.</p></Card>
        <Card title="Membership functions (importance)"><MFChart v={mf.importance} unit="Importance" /></Card>
      </div>
      <Card title="5. Fuzzy rule base"><div className="table-wrap"><table><tbody>{cfg.data.rules.map(r => <tr key={r.id}><td>{r.id}</td><td>{r.text}</td></tr>)}</tbody></table></div></Card>
      <Card title="6–9. Interactive inference: inference → aggregation → defuzzification → decision">
        <div className="grid g2"><label>Waiting time: <b>{w}</b><input type="range" min={0} max={100} value={w} onChange={e => setW(+e.target.value)} /></label>
          <label>Importance: <b>{imp}</b><input type="range" min={0} max={10} step={0.5} value={imp} onChange={e => setImp(+e.target.value)} /></label></div>
        {err && <ErrorBox error={err} />}
        {inf && <div className="grid g2">
          <div><h3>Rule firing strengths (AND = min)</h3><div className="table-wrap"><table><thead><tr><th>Waiting</th><th>Importance</th><th>→ Priority</th><th className="num">Strength</th></tr></thead><tbody>
            {inf.rule_strengths.map((r, i) => <tr key={i} style={{ opacity: r.strength > 0 ? 1 : .4 }}><td>{r.waiting}</td><td>{r.importance}</td><td>{r.priority}</td><td className="num">{fmt(r.strength, 3)}</td></tr>)}</tbody></table></div></div>
          <div><h3>Aggregated output set &amp; centroid = <span style={{ color: 'var(--brand)' }}>{fmt(inf.score)}</span></h3>
            <ResponsiveContainer width="100%" height={230}><AreaChart data={inf.aggregated}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="x" type="number" domain={[0, 100]} height={52} label={{ value: 'Priority score', position: 'insideBottom', offset: 0 }} /><YAxis domain={[0, 1]} /><Tooltip /><Area dataKey="mu" stroke="#2563EB" fill="#2563EB" fillOpacity={.3} /><ReferenceLine x={inf.score} stroke="#D97706" strokeWidth={2} /></AreaChart></ResponsiveContainer></div></div>}
        <p className="muted">Centroid defuzzification: score = Σ y·μ(y) / Σ μ(y). The scheduler runs the process with the highest score next.</p>
      </Card>
      <Card title="10. Evaluation"><p>Each run computes waiting, turnaround and response time per process, plus averages, CPU utilization and throughput, and compares fuzzy scheduling with FCFS and conventional priority on identical data. See the Comparison page.</p></Card>
    </>
  )
}
