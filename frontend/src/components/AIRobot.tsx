import { useEffect, useRef, useState } from 'react'

interface AIRobotProps {
  mood?: 'idle' | 'greeting' | 'excited'
  statusText?: string
  compact?: boolean
}

const STATUS_MESSAGES = [
  'Neural Core Ready · R² 0.9758',
  'GA & PSO · 30.42 Avg Wait',
  'Mamdani FIS · 9 Rules Active',
  'Move cursor or tap to interact',
]

export default function AIRobot({ mood = 'idle', statusText, compact = false }: AIRobotProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState({ x: 0, y: 0, tilt: 0 })
  const [hovered, setHovered] = useState(false)
  const [blinking, setBlinking] = useState(false)
  const [greeting, setGreeting] = useState(mood === 'greeting')
  const [msgIdx, setMsgIdx] = useState(0)

  // Initial friendly greeting on mount
  useEffect(() => {
    if (mood !== 'greeting') return
    const t = setTimeout(() => setGreeting(false), 2200)
    return () => clearTimeout(t)
  }, [mood])

  // Natural eye blinking
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2600
      timer = setTimeout(() => {
        if (!alive) return
        setBlinking(true)
        setTimeout(() => {
          if (alive) setBlinking(false)
          if (alive) scheduleBlink()
        }, 150)
      }, delay)
    }
    scheduleBlink()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [])

  // Smooth cursor tracking (disabled under prefers-reduced-motion)
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    let raf = 0
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = containerRef.current
        if (!el) return
        const rect = el.getBoundingClientRect()
        const cx = rect.left + rect.width / 2
        const cy = rect.top + rect.height / 2
        const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360))
        const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 300))
        setLook({
          x: Number((dx * 8).toFixed(2)),
          y: Number((dy * 5.5).toFixed(2)),
          tilt: Number((dx * 5).toFixed(2)),
        })
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  const triggerReaction = () => {
    setGreeting(true)
    setMsgIdx((i) => (i + 1) % STATUS_MESSAGES.length)
    setTimeout(() => setGreeting(false), 1600)
  }

  const active = hovered || greeting || mood === 'excited'
  const label = statusText ?? STATUS_MESSAGES[msgIdx]

  return (
    <div
      ref={containerRef}
      className={`robot-stage ${compact ? 'compact' : ''} ${active ? 'active' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={triggerReaction}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && triggerReaction()}
      aria-label="Interactive NEXUS-7 AI Robot Assistant. Click or hover to interact."
    >
      <div className="robot-orbit" aria-hidden="true">
        <span className="orbit-dot d1" />
        <span className="orbit-dot d2" />
      </div>

      <div className="robot-float">
        <svg
          viewBox="0 0 260 270"
          className="robot-svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="rbShell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="55%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#09101E" />
            </linearGradient>
            <linearGradient id="rbTrim" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
            <radialGradient id="rbGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="rbVisor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#061224" />
              <stop offset="100%" stopColor="#020611" />
            </linearGradient>
          </defs>

          {/* Ambient shadow / hover thrusters */}
          <ellipse cx="130" cy="248" rx={active ? 54 : 46} ry="9" fill="url(#rbGlow)" />

          {/* Left Arm */}
          <g className={`robot-arm-left ${greeting ? 'waving' : ''}`}>
            <rect x="44" y="148" width="22" height="48" rx="11" fill="url(#rbShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="55" cy="156" r="5" fill="#38BDF8" opacity="0.85" />
            <circle cx="55" cy="196" r="8" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.5" />
          </g>

          {/* Right Arm */}
          <g className="robot-arm-right">
            <rect x="194" y="148" width="22" height="48" rx="11" fill="url(#rbShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="205" cy="156" r="5" fill="#818CF8" opacity="0.85" />
            <circle cx="205" cy="196" r="8" fill="#1E293B" stroke="#818CF8" strokeWidth="1.5" />
          </g>

          {/* Torso */}
          <rect x="74" y="140" width="112" height="82" rx="28" fill="url(#rbShell)" stroke="#334155" strokeWidth="2.2" />
          <rect x="92" y="156" width="76" height="42" rx="14" fill="#070D19" stroke="#1E3A5F" strokeWidth="1.4" />
          {/* Chest Neural Pulse */}
          <path
            d="M104 177 L116 177 L122 165 L130 189 L138 171 L144 177 L156 177"
            fill="none"
            stroke="url(#rbTrim)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="robot-pulse"
          />
          <circle cx="130" cy="210" r="4" fill={active ? '#34D399' : '#38BDF8'} />

          {/* Neck */}
          <rect x="116" y="124" width="28" height="20" rx="6" fill="#0F172A" stroke="#334155" strokeWidth="1.8" />

          {/* Articulated Head (follows cursor) */}
          <g
            style={{
              transform: `translate(${look.x * 0.45}px, ${look.y * 0.4}px) rotate(${look.tilt}deg)`,
              transformOrigin: '130px 92px',
              transition: 'transform 120ms ease-out',
            }}
          >
            {/* Antenna */}
            <line x1="130" y1="36" x2="130" y2="18" stroke="#64748B" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="130" cy="15" r={active ? 7 : 5.5} fill={active ? '#34D399' : '#38BDF8'} className="robot-beacon" />

            {/* Side Ear Sensors */}
            <rect x="52" y="72" width="14" height="36" rx="7" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.6" />
            <rect x="194" y="72" width="14" height="36" rx="7" fill="#1E293B" stroke="#818CF8" strokeWidth="1.6" />

            {/* Head Shell */}
            <rect x="64" y="38" width="132" height="92" rx="34" fill="url(#rbShell)" stroke="url(#rbTrim)" strokeWidth="2.2" />

            {/* Visor */}
            <rect x="78" y="54" width="104" height="58" rx="22" fill="url(#rbVisor)" stroke="#1E3A5F" strokeWidth="1.5" />

            {/* Cursor-tracking Eyes */}
            <g
              style={{
                transform: `translate(${look.x}px, ${look.y}px)`,
                transition: 'transform 90ms ease-out',
              }}
            >
              {blinking ? (
                <>
                  <line x1="97" y1="82" x2="117" y2="82" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                  <line x1="143" y1="82" x2="163" y2="82" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
                </>
              ) : active ? (
                <>
                  <path d="M97 85 Q107 72 117 85" fill="none" stroke="#38BDF8" strokeWidth="4.2" strokeLinecap="round" />
                  <path d="M143 85 Q153 72 163 85" fill="none" stroke="#38BDF8" strokeWidth="4.2" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <rect x="97" y="72" width="18" height="22" rx="9" fill="#38BDF8" />
                  <rect x="145" y="72" width="18" height="22" rx="9" fill="#38BDF8" />
                  <circle cx="103" cy="78" r="3.5" fill="#E0F2FE" />
                  <circle cx="151" cy="78" r="3.5" fill="#E0F2FE" />
                </>
              )}
            </g>

            {/* Subtle Visor Smile */}
            <path
              d={active ? 'M118 99 Q130 107 142 99' : 'M122 100 Q130 104 138 100'}
              fill="none"
              stroke={active ? '#34D399' : '#38BDF8'}
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.85"
            />
          </g>
        </svg>
      </div>

      <div className="robot-pill" aria-live="polite">
        <span className={`pulse-dot ${active ? 'ok' : ''}`} />
        <span>{label}</span>
      </div>
    </div>
  )
}
