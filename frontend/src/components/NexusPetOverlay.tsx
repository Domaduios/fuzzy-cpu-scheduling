import { useEffect, useRef } from 'react'
import { MessageSquare, X } from 'lucide-react'
import { useRobot } from '../context/RobotContext'
import { useNexusPet } from '../nexus/pet/NexusPetContext'
import { PET_DIMENSIONS } from '../nexus/pet/NexusMovementEngine'
import NexusPetSprite from './NexusPetSprite'

export default function NexusPetOverlay() {
  const { settings, setChatOpen } = useRobot()
  const {
    petSettings,
    pose,
    petBubble,
    dismissPetBubble,
    startDrag,
    moveDrag,
    endDrag,
    handlePetClick,
    handlePetHover,
  } = useNexusPet()

  const dragMovedRef = useRef(false)
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!pointerDownPosRef.current) return
      if (Math.hypot(e.clientX - pointerDownPosRef.current.x, e.clientY - pointerDownPosRef.current.y) > 5) {
        dragMovedRef.current = true
      }
      moveDrag(e.clientX, e.clientY)
    }
    const onUp = () => {
      if (!pointerDownPosRef.current) return
      pointerDownPosRef.current = null
      endDrag()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [moveDrag, endDrag])

  if (!settings.enabled || !petSettings.alwaysVisible) return null

  const { w, h } = PET_DIMENSIONS[petSettings.petSize]
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const bubbleBelow = pose.y < 150
  const bubbleOnLeft = pose.x > vw - 290

  return (
    <div className="pet-viewport-layer" aria-live="polite">
      <div
        className="pet-actor"
        style={{
          transform: `translate3d(${Math.round(pose.x)}px, ${Math.round(pose.y)}px, 0)`,
          width: w,
          height: h,
        }}
        role="button"
        tabIndex={0}
        aria-label={`NEXUS-7 Autonomous AI Companion (${pose.gesture})`}
        onPointerEnter={handlePetHover}
        onPointerDown={(e) => {
          dragMovedRef.current = false
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY }
          startDrag(e.clientX, e.clientY)
        }}
        onClick={() => {
          if (!dragMovedRef.current) handlePetClick()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handlePetClick()
          }
        }}
      >
        <NexusPetSprite
          gesture={pose.gesture}
          emotion={pose.emotion}
          facing={pose.facing}
          size={petSettings.petSize}
          squash={pose.squash}
          dragging={pose.dragging}
          peekingEdge={pose.peekingEdge}
          intensity={petSettings.animationIntensity}
        />
      </div>

      {petBubble && (
        <div
          className={`pet-speech-bubble ${bubbleBelow ? 'below' : 'above'} ${bubbleOnLeft ? 'left' : 'right'}`}
          style={{
            left: Math.max(12, Math.min(vw - 292, bubbleOnLeft ? pose.x - 210 : pose.x + w - 20)),
            top: bubbleBelow ? pose.y + h + 8 : Math.max(78, pose.y - 84),
          }}
        >
          <div
            className="pet-bubble-content"
            dir="auto"
            onClick={() => {
              dismissPetBubble()
              setChatOpen(true)
            }}
            title="Click to open NEXUS-7 AI Chat"
          >
            <span>{petBubble.text}</span>
            <div className="pet-bubble-foot">
              <span className={`nexus-src-tag ${petBubble.source === 'ai' ? 'ai' : 'local'}`}>
                {petBubble.source === 'ai' ? 'Real AI' : 'Local Assistant'}
              </span>
              <span className="pet-reply-hint"><MessageSquare size={11} /> Reply</span>
            </div>
          </div>
          <button type="button" className="nexus-bubble-x" onClick={dismissPetBubble} aria-label="Dismiss bubble">
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  )
}
