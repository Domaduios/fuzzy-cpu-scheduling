import { useState } from 'react'
import type { Segment } from '../types'

export const colorFor = (pid: string, order: string[]) => `hsl(${(order.indexOf(pid) * 47) % 360} 55% 32%)`

export default function Gantt({ timeline, pids, title }: { timeline: Segment[]; pids: string[]; title?: string }) {
  const [tip, setTip] = useState<Segment | null>(null)
  if (!timeline.length) return null
  const t0 = timeline[0].start, t1 = timeline[timeline.length - 1].end, total = t1 - t0 || 1
  const step = Math.max(1, Math.ceil(total / 10 / 5) * 5)
  const ticks: number[] = []
  for (let t = Math.ceil(t0 / step) * step; t <= t1; t += step) ticks.push(t)
  const pct = (v: number) => `${((v - t0) / total) * 100}%`
  return (
    <figure className="gantt" aria-label={title ?? 'Gantt chart'}>
      {title && <figcaption>{title}</figcaption>}
      <div className="gantt-track">
        {timeline.map((s, i) => (
          <div key={i} tabIndex={0} className={`gantt-seg ${s.type}`} onMouseEnter={() => setTip(s)} onMouseLeave={() => setTip(null)} onFocus={() => setTip(s)} onBlur={() => setTip(null)}
            style={{ left: pct(s.start), width: `${((s.end - s.start) / total) * 100}%`, background: s.type === 'run' ? colorFor(s.pid!, pids) : undefined }}
            title={s.type === 'idle' ? `Idle ${s.start}–${s.end}` : `${s.pid}: ${s.start}–${s.end} (duration ${s.end - s.start})`}>
            {((s.end - s.start) / total) > 0.03 && (s.type === 'run' ? s.pid : 'idle')}
          </div>
        ))}
      </div>
      <div className="gantt-axis">{ticks.map(t => <span key={t} style={{ left: pct(t) }}>{t}</span>)}</div>
      <div className="small muted gantt-tip">{tip ? (tip.type === 'idle' ? `CPU idle from ${tip.start} to ${tip.end} (${tip.end - tip.start} units)` : `${tip.pid} · start ${tip.start} · end ${tip.end} · duration ${tip.end - tip.start}`) : 'Hover a block for details · time axis in time units'}</div>
    </figure>
  )
}
