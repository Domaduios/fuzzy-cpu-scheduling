import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { askNexusBrain, computeAIMode, fetchServerStatus, runProactiveCheck } from '../nexus/brain'
import { nexusStore } from '../nexus/context'
import { resolveLang } from '../nexus/localBrain'
import {
  clearConversation,
  DEFAULT_SETTINGS,
  loadConversation,
  loadSettings,
  resetAssistantMemory,
  saveConversation,
  saveSettings,
} from '../nexus/memory'
import { createEngineState, evaluateSignals } from '../nexus/proactive'
import type { AIMode, ChatMsg, Decision, NexusMood, NexusSettings, ServerStatus } from '../nexus/types'
import { playRobotSound, speakRobotLine, stopRobotSpeech, unlockRobotAudio, type RobotSoundKind } from '../utils/robotAudio'

export type RobotMood = NexusMood
export type RobotSettings = NexusSettings

interface RobotCtxValue {
  settings: NexusSettings
  updateSettings: (patch: Partial<NexusSettings>) => void
  mood: NexusMood
  bubbleText: string | null
  bubbleSource: 'ai' | 'local' | null
  messages: ChatMsg[]
  isThinking: boolean
  isListening: boolean
  chatOpen: boolean
  setChatOpen: (open: boolean) => void
  setListening: (listening: boolean) => void
  serverStatus: ServerStatus
  aiMode: AIMode
  lastDecision: Decision | null
  sendMessage: (text: string) => Promise<void>
  clearChat: () => void
  resetMemory: () => void
  refreshStatus: () => Promise<void>
  notifyRobot: (kind: RobotSoundKind, customText?: string) => void
  clearBubble: () => void
}

const DEFAULT_STATUS: ServerStatus = { reachable: false, configured: false, provider: null, model: null }

const RobotCtx = createContext<RobotCtxValue>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  mood: 'idle',
  bubbleText: null,
  bubbleSource: null,
  messages: [],
  isThinking: false,
  isListening: false,
  chatOpen: false,
  setChatOpen: () => {},
  setListening: () => {},
  serverStatus: DEFAULT_STATUS,
  aiMode: 'local',
  lastDecision: null,
  sendMessage: async () => {},
  clearChat: () => {},
  resetMemory: () => {},
  refreshStatus: async () => {},
  notifyRobot: () => {},
  clearBubble: () => {},
})

export const useRobot = () => useContext(RobotCtx)

export function RobotProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<NexusSettings>(loadSettings)
  const [messages, setMessages] = useState<ChatMsg[]>(() => loadConversation(loadSettings()))
  const [mood, setMood] = useState<NexusMood>('greeting')
  const [bubbleText, setBubbleText] = useState<string | null>(null)
  const [bubbleSource, setBubbleSource] = useState<'ai' | 'local' | null>(null)
  const [isThinking, setIsThinking] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [serverStatus, setServerStatus] = useState<ServerStatus>(DEFAULT_STATUS)
  const [lastDecision, setLastDecision] = useState<Decision | null>(null)

  const engineRef = useRef(createEngineState())
  const moodTimerRef = useRef<number | null>(null)
  const bubbleTimerRef = useRef<number | null>(null)
  const settingsRef = useRef(settings)
  const statusRef = useRef(serverStatus)
  const chatOpenRef = useRef(chatOpen)
  const thinkingRef = useRef(isThinking)

  settingsRef.current = settings
  statusRef.current = serverStatus
  chatOpenRef.current = chatOpen
  thinkingRef.current = isThinking

  const aiMode = computeAIMode(settings, serverStatus)

  const setTransientMood = useCallback((next: NexusMood, ms = 4500) => {
    setMood(next)
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current)
    if (next !== 'idle' && next !== 'processing' && next !== 'thinking' && next !== 'listening') {
      moodTimerRef.current = window.setTimeout(() => {
        setMood(thinkingRef.current ? 'thinking' : 'idle')
      }, ms)
    }
  }, [])

  const showBubble = useCallback((text: string, source: 'ai' | 'local' | null, ms = 8500) => {
    setBubbleText(text)
    setBubbleSource(source)
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current)
    bubbleTimerRef.current = window.setTimeout(() => setBubbleText(null), ms)
  }, [])

  const refreshStatus = useCallback(async () => {
    const st = await fetchServerStatus()
    setServerStatus(st)
  }, [])

  useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  // Initial greeting mood settle
  useEffect(() => {
    const t = window.setTimeout(() => setMood((m) => (m === 'greeting' ? 'idle' : m)), 2800)
    return () => window.clearTimeout(t)
  }, [])

  // Unlock audio & track user activity for idle/proactive signals
  useEffect(() => {
    const onPointer = () => {
      unlockRobotAudio()
      nexusStore.touch()
    }
    const onKey = () => {
      unlockRobotAudio()
      nexusStore.touch()
    }
    window.addEventListener('pointerdown', onPointer, { passive: true })
    window.addEventListener('keydown', onKey, { passive: true })
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  const updateSettings = useCallback((patch: Partial<NexusSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      if (patch.volume !== undefined) next.volume = Math.max(0, Math.min(1, Number(patch.volume)))
      if (patch.playfulness !== undefined) next.playfulness = Math.max(0, Math.min(100, Number(patch.playfulness)))
      saveSettings(next)
      if (!next.enabled || !next.voiceEnabled) stopRobotSpeech()
      if (!next.enabled) setBubbleText(null)
      if (!next.memoryEnabled) clearConversation()
      return next
    })
  }, [])

  const clearBubble = useCallback(() => {
    setBubbleText(null)
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current)
  }, [])

  const clearChat = useCallback(() => {
    setMessages([])
    clearConversation()
  }, [])

  const resetMemory = useCallback(() => {
    const fresh = resetAssistantMemory()
    setSettings(fresh)
    setMessages([])
    setBubbleText(null)
    engineRef.current = createEngineState()
  }, [])

  const setListening = useCallback((listening: boolean) => {
    setIsListening(listening)
    if (listening) {
      nexusStore.markTyping()
      setMood('listening')
    } else if (!thinkingRef.current) {
      setMood('idle')
    }
  }, [])

  const speakIfEnabled = useCallback((text: string, s: NexusSettings) => {
    if (!s.enabled || !s.voiceEnabled) return
    const { lang } = resolveLang(s.language, text)
    speakRobotLine(text, s.voiceEnabled, s.volume, lang)
  }, [])

  const sendMessage = useCallback(async (rawText: string) => {
    const text = rawText.trim()
    if (!text) return
    const s = settingsRef.current
    const st = statusRef.current

    const userMsg: ChatMsg = { id: Date.now(), role: 'user', content: text, ts: Date.now() }
    setMessages((prev) => {
      const updated = [...prev, userMsg].slice(-40)
      saveConversation(updated, s)
      return updated
    })

    setIsListening(false)
    setIsThinking(true)
    setMood('thinking')
    playRobotSound('thinking', s.enabled && s.soundEnabled, s.volume)

    const snap = nexusStore.snapshot()
    const reply = await askNexusBrain(text, messages, snap, s, st)

    setIsThinking(false)
    const botMsg: ChatMsg = {
      id: Date.now() + 1,
      role: 'assistant',
      content: reply.text,
      ts: Date.now(),
      source: reply.source,
      note: reply.note,
    }
    setMessages((prev) => {
      const updated = [...prev, botMsg].slice(-40)
      saveConversation(updated, settingsRef.current)
      return updated
    })
    nexusStore.rememberAssistant(reply.text)
    setTransientMood(reply.mood, 4500)
    playRobotSound('click', s.enabled && s.soundEnabled, s.volume)
    speakIfEnabled(reply.text, s)
  }, [messages, setTransientMood, speakIfEnabled])

  // Proactive behavioral signal evaluation loop (every 5s)
  useEffect(() => {
    if (!settings.enabled || !settings.proactiveEnabled) return
    let cancelled = false

    const tick = async () => {
      if (cancelled || thinkingRef.current) return
      const s = settingsRef.current
      const st = statusRef.current
      const snap = nexusStore.snapshot()
      const modalOpen = Boolean(document.querySelector('[role="dialog"], .modal-backdrop'))
      const ev = evaluateSignals(snap, s, engineRef.current, {
        modalOpen,
        chatOpen: chatOpenRef.current,
      })

      if (!ev.shouldCheck || ev.signals.length === 0) {
        setLastDecision({ ts: Date.now(), signals: ev.signals.map((x) => x.type), outcome: 'blocked', reason: ev.reason })
        return
      }

      const reply = await runProactiveCheck(ev.signals, snap, s, st, engineRef.current)
      if (cancelled) return

      if (!reply.speak || !reply.text) {
        setLastDecision({
          ts: Date.now(),
          signals: ev.signals.map((x) => x.type),
          outcome: 'silent',
          reason: 'Model/engine chose silence',
          source: reply.source,
        })
        return
      }

      nexusStore.rememberAssistant(reply.text)
      showBubble(reply.text, reply.source, 9500)
      setTransientMood(reply.mood, 4200)
      playRobotSound('attention', s.enabled && s.soundEnabled, s.volume)
      speakIfEnabled(reply.text, s)
      setLastDecision({
        ts: Date.now(),
        signals: ev.signals.map((x) => x.type),
        outcome: 'spoke',
        reason: ev.signals.map((x) => x.type).join('+'),
        source: reply.source,
      })
    }

    const id = window.setInterval(() => {
      void tick()
    }, 5000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [settings.enabled, settings.proactiveEnabled, showBubble, setTransientMood, speakIfEnabled])

  const notifyRobot = useCallback(
    (kind: RobotSoundKind, customText?: string) => {
      const s = settingsRef.current
      if (!s.enabled) return
      playRobotSound(kind, s.soundEnabled, s.volume)

      const moodMap: Record<RobotSoundKind, NexusMood> = {
        greeting: 'greeting',
        hover: 'curious',
        click: 'happy',
        attention: 'attention',
        processing: 'processing',
        thinking: 'thinking',
        success: 'celebrating',
        error: 'warning',
      }
      setTransientMood(moodMap[kind], kind === 'processing' || kind === 'thinking' ? 30000 : 4200)

      if (customText) {
        showBubble(customText, null, 7000)
        speakIfEnabled(customText, s)
      }
    },
    [setTransientMood, showBubble, speakIfEnabled]
  )

  return (
    <RobotCtx.Provider
      value={{
        settings,
        updateSettings,
        mood,
        bubbleText,
        bubbleSource,
        messages,
        isThinking,
        isListening,
        chatOpen,
        setChatOpen,
        setListening,
        serverStatus,
        aiMode,
        lastDecision,
        sendMessage,
        clearChat,
        resetMemory,
        refreshStatus,
        notifyRobot,
        clearBubble,
      }}
    >
      {children}
    </RobotCtx.Provider>
  )
}
