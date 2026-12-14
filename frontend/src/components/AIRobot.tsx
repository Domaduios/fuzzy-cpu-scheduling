import { useEffect, useRef, useState } from 'react'
import { useRobot, type RobotMood } from '../context/RobotContext'

interface AIRobotProps {
  mood?: RobotMood
  statusText?: string
  compact?: boolean
  onClick?: () => void
}

const STATUS_MESSAGES = [
  'Neural Core Ready · R² 0.9758',
  'GA & PSO · 30.42 Avg Wait',
  'Mamdani FIS · 9 Rules Active',
  'Click me for sound & reaction!',
]

export default function AIRobot({ mood: propMood, statusText, compact = false, onClick }: AIRobotProps) {
  const { mood: ctxMood, bubbleText, notifyRobot } = useRobot()
  const effectiveMood: RobotMood = propMood && propMood !== 'idle' ? propMood : ctxMood

  const containerRef = useRef<HTMLDivElement>(null)
  const [look, setLook] = useState({ x: 0, y: 0, tilt: 0 })
  const [hovered, setHovered] = useState(false)
  const [blinking, setBlinking] = useState(false)
  const [msgIdx, setMsgIdx] = useState(0)

  // Natural blinking
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout>
    const scheduleBlink = () => {
      const delay = 2300 + Math.random() * 2500
      timer = setTimeout(() => {
        if (!alive) return
        setBlinking(true)
        setTimeout(() => {
          if (alive) setBlinking(false)
          if (alive) scheduleBlink()
        }, 145)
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
          tilt: Number((dx * 6).toFixed(2)),
        })
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  const handleInteract = () => {
    if (onClick) {
      onClick()
      return
    }
    const next = (msgIdx + 1) % STATUS_MESSAGES.length
    setMsgIdx(next)
    notifyRobot('click', STATUS_MESSAGES[next])
  }

  const handleHoverEnter = () => {
    setHovered(true)
    if (!compact) notifyRobot('hover')
  }

  const active =
    hovered ||
    effectiveMood === 'greeting' ||
    effectiveMood === 'excited' ||
    effectiveMood === 'success' ||
    effectiveMood === 'happy' ||
    effectiveMood === 'celebrating'
  const isError = effectiveMood === 'error'
  const isWarning = effectiveMood === 'warning'
  const isProcessing = effectiveMood === 'processing' || effectiveMood === 'thinking'
  const isListening = effectiveMood === 'listening'
  const isSpeaking = effectiveMood === 'speaking'
  const isCurious = effectiveMood === 'curious'
  const isConfused = effectiveMood === 'confused' || effectiveMood === 'waiting'
  const isAttention = effectiveMood === 'attention'

  const eyeColor =
    isError ? '#F87171'
    : isWarning ? '#F59E0B'
    : effectiveMood === 'success' || effectiveMood === 'celebrating' || effectiveMood === 'happy' ? '#34D399'
    : effectiveMood === 'thinking' ? '#A78BFA'
    : isProcessing ? '#F59E0B'
    : isListening ? '#2DD4BF'
    : isConfused ? '#FBBF24'
    : '#38BDF8'
  const label = statusText ?? STATUS_MESSAGES[msgIdx]

  if (compact) {
    return (
      <div
        ref={containerRef}
        className={`robot-mini ${active ? 'active' : ''} ${isAttention ? 'wiggle' : ''}`}
        onMouseEnter={handleHoverEnter}
        onMouseLeave={() => setHovered(false)}
      >
        <svg viewBox="0 0 100 100" className="robot-mini-svg" aria-hidden="true">
          <defs>
            <linearGradient id="rmTrim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={eyeColor} />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          <ellipse cx="50" cy="91" rx="22" ry="5" fill={eyeColor} opacity="0.28" />
          <g style={{ transform: `rotate(${look.tilt * 0.8}deg)`, transformOrigin: '50px 52px', transition: 'transform 110ms ease-out' }}>
            <line x1="50" y1="18" x2="50" y2="8" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
            <circle cx="50" cy="7" r="4.5" fill={eyeColor} />
            <rect x="14" y="38" width="8" height="24" rx="4" fill="#1E293B" stroke={eyeColor} strokeWidth="1.5" />
            <rect x="78" y="38" width="8" height="24" rx="4" fill="#1E293B" stroke="#818CF8" strokeWidth="1.5" />
            <rect x="20" y="20" width="60" height="58" rx="22" fill="#0F172A" stroke="url(#rmTrim)" strokeWidth="2.5" />
            <rect x="28" y="31" width="44" height="32" rx="13" fill="#020611" stroke="#1E3A5F" strokeWidth="1.4" />
            <g style={{ transform: `translate(${look.x * 0.45}px, ${look.y * 0.4}px)`, transition: 'transform 90ms ease-out' }}>
              {blinking ? (
                <>
                  <line x1="36" y1="47" x2="45" y2="47" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
                  <line x1="55" y1="47" x2="64" y2="47" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
                </>
              ) : isError || isWarning ? (
                <>
                  <path d="M36 44 L44 50 M44 44 L36 50" stroke={eyeColor} strokeWidth="2.8" strokeLinecap="round" />
                  <path d="M56 44 L64 50 M64 44 L56 50" stroke={eyeColor} strokeWidth="2.8" strokeLinecap="round" />
                </>
              ) : isProcessing ? (
                <>
                  <circle cx="40.5" cy="47" r="4.5" fill="none" stroke={eyeColor} strokeWidth="2.4" strokeDasharray="8 4" />
                  <circle cx="59.5" cy="47" r="4.5" fill="none" stroke={eyeColor} strokeWidth="2.4" strokeDasharray="8 4" />
                </>
              ) : isConfused ? (
                <>
                  <circle cx="40.5" cy="46" r="4.8" fill={eyeColor} />
                  <line x1="55" y1="48" x2="64" y2="46" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
                </>
              ) : isCurious ? (
                <>
                  <circle cx="40.5" cy="46" r="5" fill={eyeColor} />
                  <circle cx="59.5" cy="48" r="3.6" fill={eyeColor} />
                </>
              ) : active ? (
                <>
                  <path d="M36 49 Q40.5 41 45 49" fill="none" stroke={eyeColor} strokeWidth="3.2" strokeLinecap="round" />
                  <path d="M55 49 Q59.5 41 64 49" fill="none" stroke={eyeColor} strokeWidth="3.2" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <circle cx="40.5" cy="47" r={isListening ? 5.2 : 4.5} fill={eyeColor} />
                  <circle cx="59.5" cy="47" r={isListening ? 5.2 : 4.5} fill={eyeColor} />
                </>
              )}
            </g>
            <path
              d={
                isError || isWarning
                  ? 'M43 60 Q50 56 57 60'
                  : isSpeaking
                  ? 'M42 58 Q46 54 50 58 T58 58'
                  : 'M43 57 Q50 61 57 57'
              }
              fill="none"
              stroke={eyeColor}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.85"
            />
          </g>
        </svg>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`robot-stage ${active ? 'active' : ''} ${isProcessing ? 'processing' : ''} ${isAttention ? 'wiggle' : ''}`}
      onMouseEnter={handleHoverEnter}
      onMouseLeave={() => setHovered(false)}
      onClick={handleInteract}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleInteract()}
      aria-label="Interactive NEXUS-7 AI Robot. Click or hover to interact."
    >
      {bubbleText && (
        <div className="robot-speech" role="status">
          {bubbleText}
        </div>
      )}

      <div className="robot-orbit" aria-hidden="true">
        <span className="orbit-dot d1" />
        <span className="orbit-dot d2" />
      </div>
      <div className="robot-orbit outer" aria-hidden="true">
        <span className="orbit-dot d3" />
      </div>

      <div className="robot-float">
        <svg viewBox="0 0 280 290" className="robot-svg" aria-hidden="true">
          <defs>
            <linearGradient id="rbShell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="55%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#070D19" />
            </linearGradient>
            <linearGradient id="rbTrim" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={eyeColor} />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
            <radialGradient id="rbGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={eyeColor} stopOpacity="0.48" />
              <stop offset="100%" stopColor={eyeColor} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="rbVisor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#061327" />
              <stop offset="100%" stopColor="#020611" />
            </linearGradient>
          </defs>

          {/* Anti-gravity thruster glow */}
          <ellipse cx="140" cy="266" rx={active ? 62 : 50} ry="10" fill="url(#rbGlow)" />
          <path d="M114 234 L166 234 L156 247 L124 247 Z" fill="#0F172A" stroke={eyeColor} strokeWidth="1.5" />

          {/* Left Articulated Arm */}
          <g className={`robot-arm-left ${effectiveMood === 'greeting' || effectiveMood === 'success' || effectiveMood === 'celebrating' || isAttention ? 'waving' : ''}`}>
            <rect x="44" y="150" width="24" height="54" rx="12" fill="url(#rbShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="56" cy="160" r="5.5" fill={eyeColor} opacity="0.9" />
            <circle cx="56" cy="204" r="9" fill="#0F172A" stroke={eyeColor} strokeWidth="1.8" />
          </g>

          {/* Right Articulated Arm */}
          <g className="robot-arm-right">
            <rect x="212" y="150" width="24" height="54" rx="12" fill="url(#rbShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="224" cy="160" r="5.5" fill="#818CF8" opacity="0.9" />
            <circle cx="224" cy="204" r="9" fill="#0F172A" stroke="#818CF8" strokeWidth="1.8" />
          </g>

          {/* Torso + Telemetry Equalizer */}
          <rect x="78" y="142" width="124" height="90" rx="30" fill="url(#rbShell)" stroke="url(#rbTrim)" strokeWidth="2" />
          <rect x="96" y="158" width="88" height="46" rx="14" fill="#060D1A" stroke="#1E3A5F" strokeWidth="1.5" />
          <path
            d="M106 181 L120 181 L127 167 L136 195 L145 173 L152 181 L174 181"
            fill="none"
            stroke="url(#rbTrim)"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Telemetry status LEDs */}
          <circle cx="122" cy="217" r="3.5" fill="#38BDF8" />
          <circle cx="140" cy="217" r="4.5" fill={eyeColor} />
          <circle cx="158" cy="217" r="3.5" fill="#818CF8" />

          {/* Articulated Neck */}
          <rect x="124" y="124" width="32" height="22" rx="7" fill="#0F172A" stroke="#334155" strokeWidth="2" />

          {/* Articulated Head */}
          <g
            style={{
              transform: `translate(${look.x * 0.45}px, ${look.y * 0.4}px) rotate(${look.tilt}deg)`,
              transformOrigin: '140px 90px',
              transition: 'transform 120ms ease-out',
            }}
          >
            {/* Dual Antenna */}
            <line x1="140" y1="36" x2="140" y2="15" stroke="#64748B" strokeWidth="4" strokeLinecap="round" />
            <circle cx="140" cy="13" r={active || isAttention ? 7.5 : 6} fill={eyeColor} className="robot-beacon" />

            {/* Side Ear Comms */}
            <rect x="54" y="68" width="16" height="42" rx="8" fill="#1E293B" stroke={eyeColor} strokeWidth="1.8" />
            <rect x="210" y="68" width="16" height="42" rx="8" fill="#1E293B" stroke="#818CF8" strokeWidth="1.8" />

            {/* Head Shell */}
            <rect x="68" y="36" width="144" height="96" rx="36" fill="url(#rbShell)" stroke="url(#rbTrim)" strokeWidth="2.4" />

            {/* Visor */}
            <rect x="84" y="52" width="112" height="62" rx="22" fill="url(#rbVisor)" stroke="#1E3A5F" strokeWidth="1.6" />

            {/* Cursor-Tracking Expressive Optics */}
            <g
              style={{
                transform: `translate(${look.x}px, ${look.y}px)`,
                transition: 'transform 90ms ease-out',
              }}
            >
              {blinking ? (
                <>
                  <line x1="102" y1="82" x2="124" y2="82" stroke={eyeColor} strokeWidth="3.8" strokeLinecap="round" />
                  <line x1="156" y1="82" x2="178" y2="82" stroke={eyeColor} strokeWidth="3.8" strokeLinecap="round" />
                </>
              ) : isError || isWarning ? (
                <>
                  <path d="M104 74 L122 90 M122 74 L104 90" stroke={eyeColor} strokeWidth="4" strokeLinecap="round" />
                  <path d="M158 74 L176 90 M176 74 L158 90" stroke={eyeColor} strokeWidth="4" strokeLinecap="round" />
                </>
              ) : isProcessing ? (
                <>
                  <circle cx="113" cy="82" r="10" fill="none" stroke={eyeColor} strokeWidth="3.2" strokeDasharray="18 8" />
                  <circle cx="167" cy="82" r="10" fill="none" stroke={eyeColor} strokeWidth="3.2" strokeDasharray="18 8" />
                </>
              ) : isConfused ? (
                <>
                  <rect x="103" y="70" width="20" height="24" rx="10" fill={eyeColor} />
                  <line x1="156" y1="84" x2="178" y2="79" stroke={eyeColor} strokeWidth="4" strokeLinecap="round" />
                </>
              ) : isCurious ? (
                <>
                  <rect x="102" y="68" width="22" height="26" rx="11" fill={eyeColor} />
                  <rect x="158" y="73" width="18" height="20" rx="9" fill={eyeColor} />
                </>
              ) : active ? (
                <>
                  <path d="M102 86 Q113 71 124 86" fill="none" stroke={eyeColor} strokeWidth="4.4" strokeLinecap="round" />
                  <path d="M156 86 Q167 71 178 86" fill="none" stroke={eyeColor} strokeWidth="4.4" strokeLinecap="round" />
                </>
              ) : (
                <>
                  <rect x="103" y="70" width={isListening ? 22 : 20} height={isListening ? 26 : 24} rx="10" fill={eyeColor} />
                  <rect x="157" y="70" width={isListening ? 22 : 20} height={isListening ? 26 : 24} rx="10" fill={eyeColor} />
                  <circle cx="109" cy="77" r="4" fill="#E0F2FE" />
                  <circle cx="163" cy="77" r="4" fill="#E0F2FE" />
                </>
              )}
            </g>

            {/* Mouth Expression */}
            <path
              d={
                isError || isWarning
                  ? 'M126 105 Q140 97 154 105'
                  : isSpeaking
                  ? 'M122 100 Q131 94 140 100 T158 100'
                  : isConfused
                  ? 'M130 102 L150 100'
                  : active
                  ? 'M125 99 Q140 109 155 99'
                  : 'M130 101 Q140 105 150 101'
              }
              fill="none"
              stroke={eyeColor}
              strokeWidth="2.6"
              strokeLinecap="round"
              opacity="0.9"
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
