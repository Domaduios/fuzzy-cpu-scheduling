// NexusAudioController: Web Audio API sound synthesizer + bilingual SpeechSynthesis for NEXUS-7.
// Audio unlocks strictly on valid user interaction (respects browser autoplay policy).
import type { PetSound } from './types.ts'

let audioCtx: AudioContext | null = null
let userUnlocked = false

export function unlockPetAudio(): void {
  userUnlocked = true
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctx) audioCtx = new Ctx()
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number): void {
  if (!userUnlocked || vol <= 0 || !audioCtx) return
  try {
    const now = audioCtx.currentTime + delay
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur)
    }
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.14), now + 0.014)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(now)
    osc.stop(now + dur + 0.02)
  } catch {
    // Ignore restricted audio context errors
  }
}

export interface AudioConfig {
  masterMute: boolean
  soundEnabled: boolean
  attentionSoundEnabled: boolean
  volume: number
}

export function playPetSound(kind: PetSound, cfg: AudioConfig): void {
  if (kind === 'none' || cfg.masterMute || !cfg.soundEnabled || !userUnlocked || cfg.volume <= 0) return
  if (kind === 'attention' && !cfg.attentionSoundEnabled) return
  const v = Math.max(0, Math.min(1, cfg.volume))

  switch (kind) {
    case 'walk':
      tone(220, 0.05, 'triangle', v * 0.45, 0, 180)
      tone(240, 0.05, 'triangle', v * 0.45, 0.14, 190)
      break
    case 'run':
      tone(280, 0.04, 'triangle', v * 0.5, 0, 230)
      tone(320, 0.04, 'triangle', v * 0.5, 0.08, 250)
      tone(300, 0.04, 'triangle', v * 0.5, 0.16, 240)
      break
    case 'jump':
      tone(320, 0.14, 'sine', v * 0.8, 0, 740)
      break
    case 'landing':
      tone(190, 0.09, 'triangle', v * 0.7, 0, 95)
      break
    case 'dance':
      tone(523.25, 0.09, 'square', v * 0.45, 0)
      tone(659.25, 0.09, 'square', v * 0.45, 0.1)
      tone(783.99, 0.09, 'square', v * 0.45, 0.2)
      tone(659.25, 0.09, 'triangle', v * 0.55, 0.3)
      tone(1046.5, 0.14, 'sine', v * 0.65, 0.4)
      break
    case 'attention':
      tone(784, 0.09, 'sine', v * 0.85, 0)
      tone(987.77, 0.11, 'sine', v * 0.85, 0.1)
      tone(1174.66, 0.13, 'triangle', v * 0.8, 0.21)
      break
    case 'greeting':
      tone(523.25, 0.11, 'sine', v * 0.85, 0)
      tone(659.25, 0.11, 'sine', v * 0.85, 0.1)
      tone(783.99, 0.16, 'triangle', v * 0.85, 0.2)
      break
    case 'success':
      tone(523.25, 0.09, 'triangle', v, 0)
      tone(659.25, 0.09, 'triangle', v, 0.09)
      tone(783.99, 0.11, 'triangle', v, 0.18)
      tone(1046.5, 0.2, 'sine', v, 0.27)
      break
    case 'error':
      tone(311.13, 0.14, 'sawtooth', v * 0.55, 0, 260)
      tone(233.08, 0.2, 'sawtooth', v * 0.55, 0.14, 170)
      break
    case 'click':
      tone(590, 0.07, 'triangle', v * 0.75, 0)
      tone(760, 0.08, 'sine', v * 0.7, 0.05)
      break
    case 'sleep':
      tone(440, 0.18, 'sine', v * 0.5, 0, 280)
      tone(330, 0.24, 'sine', v * 0.45, 0.18, 220)
      break
    case 'wake':
      tone(330, 0.1, 'sine', v * 0.7, 0, 520)
      tone(523.25, 0.14, 'triangle', v * 0.75, 0.11, 784)
      break
  }
}

export function speakPetLine(text: string, enabled: boolean, masterMute: boolean, volume: number, lang: 'en' | 'ar'): void {
  if (!enabled || masterMute || !userUnlocked || volume <= 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = lang === 'ar' ? 'ar-EG' : 'en-US'
    utter.volume = Math.max(0, Math.min(1, volume))
    utter.rate = 1.06
    utter.pitch = 1.12
    window.speechSynthesis.speak(utter)
  } catch {
    // Ignore speech synthesis errors
  }
}

export function stopPetSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }
  }
}
