import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRobot } from '../../context/RobotContext'
import { nexusStore } from '../context'
import { resolveLang } from '../localBrain'
import { playPetSound, startPetSpeech, stopPetSpeech, unlockPetAudio } from './NexusAudioController'
import {
  canSpeakMessage,
  createInactivityState,
  markMessageSpoken,
  markUserActivity,
  recordDiagnostic,
  requestPetDecision,
  shouldTriggerInactivityAttention,
  tryAcceptEvent,
  updatePointerTracker,
  type DiagnosticEntry,
} from './NexusBehaviorBrain'
import { getGestureSpec, pickRandomGesture } from './NexusGestureRegistry'
import { NexusMovementEngine, PET_DIMENSIONS } from './NexusMovementEngine'
import { DEFAULT_PET_SETTINGS, loadPetSettings, resetPetSettings, savePetSettings } from './NexusPetController'
import type { PetDecision, PetEmotion, PetGesture, PetMovement, PetPose, PetSettings, PetSound } from './types'

interface NexusPetCtxValue {
  petSettings: PetSettings
  updatePetSettings: (patch: Partial<PetSettings>) => void
  resetAllPetSettings: () => void
  pose: PetPose
  petBubble: { text: string; source: 'ai' | 'local' } | null
  dismissPetBubble: () => void
  triggerPetAction: (
    gesture: PetGesture,
    movement?: PetMovement,
    emotion?: PetEmotion,
    message?: string,
    sound?: PetSound,
  ) => void
  startDrag: (clientX: number, clientY: number) => void
  moveDrag: (clientX: number, clientY: number) => void
  endDrag: () => void
  handlePetClick: () => void
  handlePetHover: () => void
  lastPetDecision: PetDecision | null
  getDiagnostics: () => DiagnosticEntry[]
}

const DEFAULT_POSE: PetPose = {
  x: 820,
  y: 620,
  vx: 0,
  vy: 0,
  facing: -1,
  gesture: 'wave',
  emotion: 'happy',
  dragging: false,
  grounded: true,
  squash: 1,
  peekingEdge: null,
}

const NexusPetCtx = createContext<NexusPetCtxValue>({
  petSettings: DEFAULT_PET_SETTINGS,
  updatePetSettings: () => {},
  resetAllPetSettings: () => {},
  pose: DEFAULT_POSE,
  petBubble: null,
  dismissPetBubble: () => {},
  triggerPetAction: () => {},
  startDrag: () => {},
  moveDrag: () => {},
  endDrag: () => {},
  handlePetClick: () => {},
  handlePetHover: () => {},
  lastPetDecision: null,
  getDiagnostics: () => [],
})

export const useNexusPet = () => useContext(NexusPetCtx)

export function NexusPetProvider({ children }: { children: ReactNode }) {
  const { settings, aiMode, serverStatus, chatOpen, isThinking } = useRobot()
  const [petSettings, setPetSettings] = useState<PetSettings>(loadPetSettings)
  const [pose, setPose] = useState<PetPose>(DEFAULT_POSE)
  const [petBubble, setPetBubble] = useState<{ text: string; source: 'ai' | 'local' } | null>(null)
  const [lastPetDecision, setLastPetDecision] = useState<PetDecision | null>(null)

  const petRef = useRef(petSettings)
  const settingsRef = useRef(settings)
  const aiModeRef = useRef(aiMode)
  const statusRef = useRef(serverStatus)
  const chatOpenRef = useRef(chatOpen)
  const thinkingRef = useRef(isThinking)

  petRef.current = petSettings
  settingsRef.current = settings
  aiModeRef.current = aiMode
  statusRef.current = serverStatus
  chatOpenRef.current = chatOpen
  thinkingRef.current = isThinking

  const engineRef = useRef<NexusMovementEngine | null>(null)
  const trackerRef = useRef(createInactivityState())
  const cursorRef = useRef<{ x: number; y: number; vx: number; vy: number; ts: number } | null>(null)
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 45, dy: 55 })
  const bubbleTimerRef = useRef<number | null>(null)
  const lastResultSeqRef = useRef(0)
  const lastErrorCountRef = useRef(0)
  const lastDodgeAtRef = useRef(0)

  const playSound = useCallback((kind: PetSound) => {
    const p = petRef.current
    const s = settingsRef.current
    playPetSound(kind, {
      masterMute: p.masterMute || !s.enabled,
      soundEnabled: s.soundEnabled,
      attentionSoundEnabled: p.attentionSoundEnabled,
      volume: s.volume,
    })
  }, [])

  const showBubble = useCallback((eventId: string, text: string, source: 'ai' | 'local', ms = 8500) => {
    if (!text) return
    const p = petRef.current
    if (!canSpeakMessage(trackerRef.current, text, p)) return
    markMessageSpoken(trackerRef.current, text)
    setPetBubble({ text, source })
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current)
    bubbleTimerRef.current = window.setTimeout(() => setPetBubble(null), ms)
    const s = settingsRef.current
    if (!p.masterMute && s.enabled && s.voiceEnabled) {
      const { lang } = resolveLang(s.language, text)
      const res = startPetSpeech({
        eventId,
        text,
        enabled: s.voiceEnabled,
        masterMute: p.masterMute,
        volume: s.volume,
        lang,
        onState: (st, detail) => {
          if (st === 'speaking') recordDiagnostic(trackerRef.current, 'speech_started', detail ?? eventId)
          else if (st === 'completed') recordDiagnostic(trackerRef.current, 'speech_completed', detail ?? eventId)
          else if (detail === 'speech_replay_prevented') recordDiagnostic(trackerRef.current, 'speech_replay_prevented', eventId)
        },
      })
      if (!res.started && res.reason === 'duplicate_event_id') {
        recordDiagnostic(trackerRef.current, 'speech_replay_prevented', eventId)
      }
    }
  }, [])

  const dismissPetBubble = useCallback(() => {
    setPetBubble(null)
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current)
  }, [])

  const applyDecision = useCallback(
    (d: PetDecision) => {
      setLastPetDecision(d)
      if (d.decision !== 'act') {
        recordDiagnostic(trackerRef.current, 'ai_rejected', d.reason || 'stay_silent')
        return
      }
      const evId = d.eventId ?? `evt_${Date.now()}`
      if (!tryAcceptEvent(trackerRef.current, evId)) return
      recordDiagnostic(trackerRef.current, 'ai_accepted', `${evId}:${d.gesture}`)

      const eng = engineRef.current
      if (!eng) return
      const p = petRef.current
      let g = d.gesture
      if (!p.enableDancing && (g === 'dance' || g === 'breakdance')) g = 'wave'
      if (!p.enablePlayfulGestures && getGestureSpec(g).isPlayful) g = 'walk'
      recordDiagnostic(trackerRef.current, 'gesture_started', g)
      eng.setAction(
        g,
        p.autonomousMovement ? d.movement : 'stay',
        d.emotion,
        d.durationMs,
        cursorRef.current ? { x: cursorRef.current.x, y: cursorRef.current.y } : null,
        p.movementSpeed,
        p.movementArea,
      )
      playSound(d.sound !== 'none' ? d.sound : getGestureSpec(g).sound)
      if (d.speak && d.message) {
        nexusStore.rememberAssistant(d.message)
        showBubble(evId, d.message, d.source, 9000)
      }
    },
    [playSound, showBubble],
  )

  const triggerPetAction = useCallback(
    (
      gesture: PetGesture,
      movement: PetMovement = 'roam',
      emotion: PetEmotion = 'playful',
      message?: string,
      sound?: PetSound,
    ) => {
      const spec = getGestureSpec(gesture)
      const p = petRef.current
      const eng = engineRef.current
      if (!eng) return
      recordDiagnostic(trackerRef.current, 'gesture_started', gesture)
      eng.setAction(
        gesture,
        movement,
        emotion,
        spec.defaultDurationMs,
        cursorRef.current ? { x: cursorRef.current.x, y: cursorRef.current.y } : null,
        p.movementSpeed,
        p.movementArea,
      )
      playSound(sound ?? spec.sound)
      if (message) {
        nexusStore.rememberAssistant(message)
        showBubble(`manual_${Date.now()}`, message, 'local', 7500)
      }
    },
    [playSound, showBubble],
  )

  const updatePetSettings = useCallback((patch: Partial<PetSettings>) => {
    setPetSettings((prev) => {
      const next = { ...prev, ...patch }
      savePetSettings(next)
      if (next.masterMute) stopPetSpeech()
      if (patch.sleeping === true) {
        engineRef.current?.setAction('sleep', 'stay', 'sleepy', 60000, null)
        playPetSound('sleep', { masterMute: next.masterMute, soundEnabled: settingsRef.current.soundEnabled, attentionSoundEnabled: next.attentionSoundEnabled, volume: settingsRef.current.volume })
      } else if (patch.sleeping === false && prev.sleeping) {
        engineRef.current?.setAction('wake_up', 'stay', 'happy', 1600, null)
        playPetSound('wake', { masterMute: next.masterMute, soundEnabled: settingsRef.current.soundEnabled, attentionSoundEnabled: next.attentionSoundEnabled, volume: settingsRef.current.volume })
      }
      if (engineRef.current && typeof window !== 'undefined') {
        engineRef.current.resize(window.innerWidth, window.innerHeight, next.petSize, next.movementArea)
      }
      return next
    })
  }, [])

  const resetAllPetSettings = useCallback(() => {
    const fresh = resetPetSettings()
    setPetSettings(fresh)
    if (engineRef.current && typeof window !== 'undefined') {
      engineRef.current.resize(window.innerWidth, window.innerHeight, fresh.petSize, fresh.movementArea)
    }
  }, [])

  // Initialize movement engine + requestAnimationFrame loop + resize + pointer/focus listeners
  useEffect(() => {
    const eng = new NexusMovementEngine(
      window.innerWidth,
      window.innerHeight,
      petRef.current.petSize,
      petRef.current.movementArea,
      () => playSound('landing'),
    )
    engineRef.current = eng
    setPose({ ...eng.pose })

    let raf = 0
    let lastT = performance.now()
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

    const frame = (now: number) => {
      const dt = (now - lastT) / 1000
      lastT = now
      const p = petRef.current
      if (!p.paused && !p.sleeping && settingsRef.current.enabled) {
        eng.step(dt, now, reduced)
      }
      setPose({ ...eng.pose })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    const onResize = () => eng.resize(window.innerWidth, window.innerHeight, petRef.current.petSize, petRef.current.movementArea)

    const onPointerMove = (e: PointerEvent) => {
      const now = Date.now()
      updatePointerTracker(trackerRef.current, e.clientX, e.clientY, now)
      const prev = cursorRef.current
      const dt = prev ? Math.max(0.016, (now - prev.ts) / 1000) : 0.1
      const vx = prev ? (e.clientX - prev.x) / dt : 0
      const vy = prev ? (e.clientY - prev.y) / dt : 0
      cursorRef.current = { x: e.clientX, y: e.clientY, vx, vy, ts: now }

      const p = petRef.current
      if (!p.enableCursorInteraction || p.sleeping || p.paused || eng.pose.dragging || !settingsRef.current.enabled) return
      const { w, h } = PET_DIMENSIONS[p.petSize]
      const cx = eng.pose.x + w / 2
      const cy = eng.pose.y + h / 2
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy)
      const speed = Math.hypot(vx, vy)
      if (dist < 115 && speed > 750 && now - lastDodgeAtRef.current > 3500) {
        lastDodgeAtRef.current = now
        eng.setAction('run', 'dodge_cursor', 'mischievous', 1300, { x: e.clientX, y: e.clientY }, p.movementSpeed, p.movementArea)
        playSound('jump')
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null
      if (!el || !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return
      nexusStore.markTyping()
      markUserActivity(trackerRef.current)
      const rect = el.getBoundingClientRect()
      eng.evadeRect(rect, petRef.current.petSize)
    }

    const onUserActivity = () => {
      markUserActivity(trackerRef.current)
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onUserActivity, { passive: true })
    window.addEventListener('keydown', onUserActivity, { passive: true })
    window.addEventListener('focusin', onFocusIn)
    return () => {
      cancelAnimationFrame(raf)
      stopPetSpeech()
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onUserActivity)
      window.removeEventListener('keydown', onUserActivity)
      window.removeEventListener('focusin', onFocusIn)
    }
  }, [playSound])

  // Behavior brain loop: 7-second inactivity session check, autonomous roaming, and real result/error reactions
  useEffect(() => {
    let busy = false
    let cancelled = false
    const id = window.setInterval(async () => {
      if (cancelled || busy || thinkingRef.current) return
      const p = petRef.current
      const s = settingsRef.current
      if (!s.enabled || p.sleeping || p.paused) return
      const snap = nexusStore.snapshot()

      // 1. Celebrate new algorithm result
      const latest = snap.results[snap.results.length - 1]
      if (latest && latest.id > lastResultSeqRef.current) {
        lastResultSeqRef.current = latest.id
        const eventId = `result_${latest.id}`
        busy = true
        const d = await requestPetDecision(
          eventId,
          [{ type: 'result', facts: { algo: latest.algo, avgWait: latest.avgWait, baselines: latest.baselines } }],
          snap, s, p, aiModeRef.current, statusRef.current, trackerRef.current,
        )
        if (!cancelled) applyDecision(d)
        busy = false
        return
      }

      // 2. React to new error
      if (snap.errors.length > lastErrorCountRef.current) {
        lastErrorCountRef.current = snap.errors.length
        const eventId = `error_${snap.errors.length}`
        busy = true
        const d = await requestPetDecision(
          eventId,
          [{ type: 'errors', facts: { count: snap.errors.length } }],
          snap, s, p, aiModeRef.current, statusRef.current, trackerRef.current,
        )
        if (!cancelled) applyDecision(d)
        busy = false
        return
      }

      // 3. 7-second pointer inactivity attention check (once per inactivity session)
      const modalOpen = Boolean(document.querySelector('[role="dialog"], .modal-backdrop'))
      const activeEl = document.activeElement?.tagName ?? ''
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl)
      const inact = shouldTriggerInactivityAttention(trackerRef.current, snap, s, p, {
        typing,
        modalOpen,
        chatOpen: chatOpenRef.current,
      })
      if (inact.trigger) {
        trackerRef.current.sessionHandled = true
        trackerRef.current.lastAttentionAt = Date.now()
        recordDiagnostic(trackerRef.current, 'inactivity_created', inact.eventId)
        busy = true
        const d = await requestPetDecision(
          inact.eventId,
          [{ type: 'idle', facts: { pointerIdleSec: Math.round(inact.pointerIdleSec), page: snap.page } }],
          snap, s, p, aiModeRef.current, statusRef.current, trackerRef.current,
        )
        if (!cancelled) applyDecision(d)
        busy = false
        return
      }

      // 4. Periodic autonomous Shimeji roaming / playful action (silent movement, never repeats speech)
      const now = Date.now()
      const roamMs = Math.max(5, p.roamFrequencySec) * 1000
      if (p.autonomousMovement && !typing && !modalOpen && !snap.running && now - trackerRef.current.lastRoamAt >= roamMs) {
        trackerRef.current.lastRoamAt = now
        const eng = engineRef.current
        if (eng && eng.pose.gesture === 'idle') {
          const g = pickRandomGesture(p.enableDancing, p.enablePlayfulGestures)
          const mv: PetMovement =
            g === 'sit' || g === 'stretch' || g === 'yawn' ? 'stay'
            : g === 'peekaboo' || g === 'peek' ? 'edge_peek'
            : g === 'spin' || g === 'dance' || g === 'breakdance' ? 'roam'
            : 'random_walk'
          triggerPetAction(g, mv, 'playful')
        }
      }
    }, 1000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [applyDecision, triggerPetAction])

  const startDrag = useCallback((clientX: number, clientY: number) => {
    unlockPetAudio()
    const eng = engineRef.current
    if (!eng || !petRef.current.enableDragDrop) return
    dragOffsetRef.current = { dx: clientX - eng.pose.x, dy: clientY - eng.pose.y }
    eng.startDrag()
    playSound('click')
  }, [playSound])

  const moveDrag = useCallback((clientX: number, clientY: number) => {
    const eng = engineRef.current
    if (!eng || !eng.pose.dragging) return
    eng.moveDrag(clientX - dragOffsetRef.current.dx, clientY - dragOffsetRef.current.dy)
  }, [])

  const endDrag = useCallback(() => {
    const eng = engineRef.current
    if (!eng || !eng.pose.dragging) return
    eng.endDrag()
    playSound('landing')
  }, [playSound])

  const handlePetClick = useCallback(() => {
    unlockPetAudio()
    const p = petRef.current
    if (p.sleeping) {
      updatePetSettings({ sleeping: false })
      return
    }
    const g: PetGesture = p.enablePlayfulGestures ? (Math.random() < 0.5 ? 'double_jump' : 'celebrate') : 'jump'
    triggerPetAction(g, 'stay', 'excited', undefined, 'click')
  }, [triggerPetAction, updatePetSettings])

  const handlePetHover = useCallback(() => {
    const eng = engineRef.current
    if (!eng || eng.pose.dragging || petRef.current.sleeping) return
    if (eng.pose.gesture === 'idle') {
      eng.setAction('wave', 'stay', 'happy', 1500, null)
    }
  }, [])

  const getDiagnostics = useCallback(() => [...trackerRef.current.diagnostics], [])

  return (
    <NexusPetCtx.Provider
      value={{
        petSettings,
        updatePetSettings,
        resetAllPetSettings,
        pose,
        petBubble,
        dismissPetBubble,
        triggerPetAction,
        startDrag,
        moveDrag,
        endDrag,
        handlePetClick,
        handlePetHover,
        lastPetDecision,
        getDiagnostics,
      }}
    >
      {children}
    </NexusPetCtx.Provider>
  )
}
