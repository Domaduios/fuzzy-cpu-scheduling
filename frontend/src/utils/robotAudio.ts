// Lightweight Web Audio API + optional local SpeechSynthesis for NEXUS-7
// Respects browser autoplay rules: audio unlocks only after first user interaction.

let audioCtx: AudioContext | null = null
let userUnlocked = false

export function unlockRobotAudio(): void {
  userUnlocked = true
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctx) audioCtx = new Ctx()
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
}

export type RobotSoundKind = 'greeting' | 'hover' | 'click' | 'attention' | 'processing' | 'thinking' | 'success' | 'error'

function playTone(freq: number, duration: number, type: OscillatorType, volume: number, delay = 0): void {
  if (!userUnlocked || volume <= 0 || !audioCtx) return
  try {
    const now = audioCtx.currentTime + delay
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.16), now + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    osc.connect(gain)
    gain.connect(audioCtx.destination)
    osc.start(now)
    osc.stop(now + duration + 0.02)
  } catch {
    // Ignore audio context errors in restricted environments
  }
}

export function playRobotSound(kind: RobotSoundKind, enabled: boolean, volume: number): void {
  if (!enabled || !userUnlocked || volume <= 0) return
  switch (kind) {
    case 'greeting':
      playTone(523.25, 0.12, 'sine', volume, 0)
      playTone(659.25, 0.12, 'sine', volume, 0.11)
      playTone(783.99, 0.18, 'triangle', volume, 0.22)
      break
    case 'hover':
      playTone(680, 0.07, 'sine', volume * 0.65, 0)
      break
    case 'click':
      playTone(580, 0.08, 'triangle', volume * 0.85, 0)
      playTone(740, 0.09, 'sine', volume * 0.75, 0.06)
      break
    case 'attention':
      playTone(784, 0.09, 'sine', volume * 0.8, 0)
      playTone(987.77, 0.12, 'sine', volume * 0.8, 0.1)
      break
    case 'processing':
      playTone(440, 0.1, 'sine', volume * 0.7, 0)
      playTone(554.37, 0.12, 'sine', volume * 0.7, 0.12)
      break
    case 'thinking':
      playTone(493.88, 0.06, 'sine', volume * 0.55, 0)
      playTone(622.25, 0.07, 'sine', volume * 0.55, 0.09)
      break
    case 'success':
      playTone(523.25, 0.1, 'triangle', volume, 0)
      playTone(659.25, 0.1, 'triangle', volume, 0.09)
      playTone(783.99, 0.12, 'triangle', volume, 0.18)
      playTone(1046.5, 0.22, 'sine', volume, 0.28)
      break
    case 'error':
      playTone(311.13, 0.16, 'sawtooth', volume * 0.6, 0)
      playTone(233.08, 0.22, 'sawtooth', volume * 0.6, 0.16)
      break
  }
}

export function speakRobotLine(text: string, voiceEnabled: boolean, volume: number, lang?: 'en' | 'ar'): void {
  if (!voiceEnabled || !userUnlocked || volume <= 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) return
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

export function stopRobotSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      // ignore
    }
  }
}
