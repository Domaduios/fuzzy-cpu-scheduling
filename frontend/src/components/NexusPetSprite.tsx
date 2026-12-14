import { useEffect, useState } from 'react'
import type { PetEmotion, PetGesture, PetSize } from '../nexus/pet/types'
import { PET_DIMENSIONS } from '../nexus/pet/NexusMovementEngine'

interface Props {
  gesture: PetGesture
  emotion: PetEmotion
  facing: 1 | -1
  size: PetSize
  squash: number
  dragging: boolean
  peekingEdge: 'left' | 'right' | null
  intensity: number
}

const EMOTION_COLOR: Record<PetEmotion, string> = {
  playful: '#38BDF8',
  curious: '#60A5FA',
  happy: '#34D399',
  sleepy: '#94A3B8',
  mischievous: '#A78BFA',
  focused: '#2DD4BF',
  excited: '#FBBF24',
  proud: '#34D399',
  annoyed: '#FB923C',
  confused: '#F59E0B',
  encouraging: '#38BDF8',
}

export default function NexusPetSprite({
  gesture,
  emotion,
  facing,
  size,
  squash,
  dragging,
  peekingEdge,
}: Props) {
  const [blinking, setBlinking] = useState(false)
  const { w, h } = PET_DIMENSIONS[size]
  const eyeColor = EMOTION_COLOR[emotion] ?? '#38BDF8'
  const isSleeping = gesture === 'sleep' || gesture === 'yawn' || gesture === 'play_dead'
  const isHappy = gesture === 'celebrate' || gesture === 'applaud' || gesture === 'happy_bounce' || gesture === 'dance' || gesture === 'breakdance' || emotion === 'excited' || emotion === 'proud'
  const isSurprise = gesture === 'surprise' || gesture === 'trip' || gesture === 'facepalm'

  useEffect(() => {
    let alive = true
    let t: ReturnType<typeof setTimeout>
    const loop = () => {
      t = setTimeout(() => {
        if (!alive) return
        setBlinking(true)
        setTimeout(() => {
          if (alive) setBlinking(false)
          if (alive) loop()
        }, 140)
      }, 2400 + Math.random() * 2400)
    }
    loop()
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [])

  const scaleX = (1 / Math.max(0.7, squash)) * facing
  const scaleY = squash

  return (
    <div
      className={`pet-sprite pet-g-${gesture} ${dragging ? 'pet-dragging' : ''} ${peekingEdge ? `pet-peek-${peekingEdge}` : ''}`}
      style={{
        width: w,
        height: h,
        transform: `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`,
      }}
    >
      <svg viewBox="0 0 180 220" width={w} height={h} aria-hidden="true" className="pet-svg">
        <defs>
          <radialGradient id="petShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={eyeColor} stopOpacity="0.45" />
            <stop offset="100%" stopColor={eyeColor} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="petShell" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#0B1222" />
          </linearGradient>
          <linearGradient id="petTrim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={eyeColor} />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="90" cy="206" rx="44" ry="8" fill="url(#petShadow)" />

        <g className="pet-body-rig">
          {/* Left & Right Articulated Legs */}
          <g className="pet-leg-left">
            <rect x="64" y="156" width="16" height="36" rx="8" fill="url(#petShell)" stroke={eyeColor} strokeWidth="2" />
            <rect x="58" y="186" width="24" height="12" rx="6" fill="#0F172A" stroke="#818CF8" strokeWidth="1.8" />
          </g>
          <g className="pet-leg-right">
            <rect x="100" y="156" width="16" height="36" rx="8" fill="url(#petShell)" stroke={eyeColor} strokeWidth="2" />
            <rect x="98" y="186" width="24" height="12" rx="6" fill="#0F172A" stroke="#818CF8" strokeWidth="1.8" />
          </g>

          {/* Left Arm */}
          <g className="pet-arm-left">
            <rect x="26" y="108" width="18" height="44" rx="9" fill="url(#petShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="35" cy="116" r="4.5" fill={eyeColor} />
            <circle cx="35" cy="152" r="7.5" fill="#0F172A" stroke={eyeColor} strokeWidth="1.8" />
          </g>

          {/* Right Arm */}
          <g className="pet-arm-right">
            <rect x="136" y="108" width="18" height="44" rx="9" fill="url(#petShell)" stroke="#334155" strokeWidth="2" />
            <circle cx="145" cy="116" r="4.5" fill="#818CF8" />
            <circle cx="145" cy="152" r="7.5" fill="#0F172A" stroke="#818CF8" strokeWidth="1.8" />
          </g>

          {/* Torso */}
          <rect x="48" y="100" width="84" height="62" rx="22" fill="url(#petShell)" stroke="url(#petTrim)" strokeWidth="2.4" />
          <rect x="62" y="114" width="56" height="28" rx="10" fill="#040914" stroke="#1E3A5F" strokeWidth="1.4" />
          <path
            d="M68 128 L78 128 L83 119 L89 137 L95 122 L100 128 L112 128"
            fill="none"
            stroke="url(#petTrim)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="76" cy="150" r="3" fill="#38BDF8" />
          <circle cx="90" cy="150" r="3.8" fill={eyeColor} />
          <circle cx="104" cy="150" r="3" fill="#818CF8" />

          {/* Head */}
          <g className="pet-head">
            <line x1="90" y1="26" x2="90" y2="10" stroke="#64748B" strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="90" cy="9" r="6" fill={eyeColor} className="robot-beacon" />

            <rect x="30" y="46" width="12" height="30" rx="6" fill="#1E293B" stroke={eyeColor} strokeWidth="1.8" />
            <rect x="138" y="46" width="12" height="30" rx="6" fill="#1E293B" stroke="#818CF8" strokeWidth="1.8" />

            <rect x="40" y="26" width="100" height="68" rx="26" fill="url(#petShell)" stroke="url(#petTrim)" strokeWidth="2.4" />
            <rect x="52" y="38" width="76" height="44" rx="16" fill="#020611" stroke="#1E3A5F" strokeWidth="1.5" />

            {/* Eyes */}
            {blinking || isSleeping ? (
              <>
                <line x1="65" y1="58" x2="81" y2="58" stroke={eyeColor} strokeWidth="3.5" strokeLinecap="round" />
                <line x1="99" y1="58" x2="115" y2="58" stroke={eyeColor} strokeWidth="3.5" strokeLinecap="round" />
              </>
            ) : isSurprise ? (
              <>
                <circle cx="73" cy="58" r="8" fill="none" stroke={eyeColor} strokeWidth="3.2" />
                <circle cx="107" cy="58" r="8" fill="none" stroke={eyeColor} strokeWidth="3.2" />
                <circle cx="73" cy="58" r="2.8" fill={eyeColor} />
                <circle cx="107" cy="58" r="2.8" fill={eyeColor} />
              </>
            ) : isHappy ? (
              <>
                <path d="M64 61 Q73 49 82 61" fill="none" stroke={eyeColor} strokeWidth="3.8" strokeLinecap="round" />
                <path d="M98 61 Q107 49 116 61" fill="none" stroke={eyeColor} strokeWidth="3.8" strokeLinecap="round" />
              </>
            ) : (
              <>
                <rect x="65" y="49" width="16" height="19" rx="8" fill={eyeColor} />
                <rect x="99" y="49" width="16" height="19" rx="8" fill={eyeColor} />
                <circle cx="70" cy="54" r="3" fill="#E0F2FE" />
                <circle cx="104" cy="54" r="3" fill="#E0F2FE" />
              </>
            )}

            {/* Mouth */}
            <path
              d={
                isSleeping
                  ? 'M84 74 Q90 72 96 74'
                  : isSurprise
                  ? 'M85 73 A5 5 0 1 0 95 73 A5 5 0 1 0 85 73'
                  : isHappy
                  ? 'M78 70 Q90 79 102 70'
                  : 'M82 72 Q90 75 98 72'
              }
              fill="none"
              stroke={eyeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        </g>

        {gesture === 'sleep' && (
          <text x="134" y="28" fill={eyeColor} fontSize="16" fontWeight="700" className="pet-zzz">Zzz</text>
        )}
      </svg>
    </div>
  )
}
