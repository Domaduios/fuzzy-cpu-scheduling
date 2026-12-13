import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { playRobotSound, speakRobotLine, stopRobotSpeech, unlockRobotAudio, type RobotSoundKind } from '../utils/robotAudio'

export type RobotMood = 'idle' | 'greeting' | 'excited' | 'processing' | 'success' | 'error' | 'attention'

export interface RobotSettings {
  enabled: boolean
  attentionEnabled: boolean
  soundEnabled: boolean
  voiceEnabled: boolean
  volume: number
}

const DEFAULT_SETTINGS: RobotSettings = {
  enabled: true,
  attentionEnabled: true,
  soundEnabled: true,
  voiceEnabled: false,
  volume: 0.45,
}

const STORAGE_KEY = 'aethersched_nexus7_settings'

const PLAYFUL_LINES = [
  'Hey! You forgot about me.',
  'Are we optimizing or just staring at the screen?',
  'I found something interesting in the queue!',
  'Need help with this algorithm?',
  'Come on, let us improve that schedule!',
  'Psst... I have a tip for you.',
  'That result looks promising!',
  'You have been here a while. Take a quick stretch!',
]

interface RobotCtxValue {
  settings: RobotSettings
  updateSettings: (patch: Partial<RobotSettings>) => void
  mood: RobotMood
  bubbleText: string | null
  notifyRobot: (kind: RobotSoundKind, customText?: string) => void
  clearBubble: () => void
}

const RobotCtx = createContext<RobotCtxValue>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
  mood: 'idle',
  bubbleText: null,
  notifyRobot: () => {},
  clearBubble: () => {},
})

export const useRobot = () => useContext(RobotCtx)

export function RobotProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<RobotSettings>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS
  })
  const [mood, setMood] = useState<RobotMood>('greeting')
  const [bubbleText, setBubbleText] = useState<string | null>(null)
  const [lastIdx, setLastIdx] = useState(-1)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // ignore
    }
    if (!settings.soundEnabled || !settings.voiceEnabled) stopRobotSpeech()
  }, [settings])

  // Unlock Web Audio on first user pointer/key gesture
  useEffect(() => {
    const unlock = () => unlockRobotAudio()
    window.addEventListener('pointerdown', unlock, { once: true, passive: true })
    window.addEventListener('keydown', unlock, { once: true, passive: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  // Clear initial greeting mood
  useEffect(() => {
    const t = setTimeout(() => setMood('idle'), 2200)
    return () => clearTimeout(t)
  }, [])

  // Controlled playful attention-seeking interval (never repeats same line consecutively)
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!settings.enabled || !settings.attentionEnabled || reduced) return
    const timer = setInterval(() => {
      let next = Math.floor(Math.random() * PLAYFUL_LINES.length)
      if (next === lastIdx) next = (next + 1) % PLAYFUL_LINES.length
      setLastIdx(next)
      const line = PLAYFUL_LINES[next]
      setMood('attention')
      setBubbleText(line)
      playRobotSound('attention', settings.soundEnabled, settings.volume)
      setTimeout(() => {
        setMood('idle')
        setBubbleText((cur) => (cur === line ? null : cur))
      }, 5200)
    }, 34000)
    return () => clearInterval(timer)
  }, [settings.enabled, settings.attentionEnabled, settings.soundEnabled, settings.volume, lastIdx])

  const updateSettings = useCallback((patch: Partial<RobotSettings>) => {
    unlockRobotAudio()
    setSettings((prev) => ({ ...prev, ...patch }))
  }, [])

  const notifyRobot = useCallback(
    (kind: RobotSoundKind, customText?: string) => {
      unlockRobotAudio()
      playRobotSound(kind, settings.soundEnabled, settings.volume)
      if (customText) {
        setBubbleText(customText)
        speakRobotLine(customText, settings.voiceEnabled, settings.volume)
      }
      const nextMood: RobotMood =
        kind === 'processing'
          ? 'processing'
          : kind === 'success'
          ? 'success'
          : kind === 'error'
          ? 'error'
          : kind === 'greeting'
          ? 'greeting'
          : kind === 'attention'
          ? 'attention'
          : 'excited'
      setMood(nextMood)
      if (kind !== 'processing') {
        setTimeout(() => {
          setMood('idle')
          if (customText) setBubbleText((cur) => (cur === customText ? null : cur))
        }, 3800)
      }
    },
    [settings.soundEnabled, settings.voiceEnabled, settings.volume],
  )

  const clearBubble = useCallback(() => setBubbleText(null), [])

  return (
    <RobotCtx.Provider value={{ settings, updateSettings, mood, bubbleText, notifyRobot, clearBubble }}>
      {children}
    </RobotCtx.Provider>
  )
}
