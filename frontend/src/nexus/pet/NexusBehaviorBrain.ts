// NexusBehaviorBrain: priority state machine, 7-second pointer inactivity detection, and Gemini/Local decision engine.
import { resolveLang } from '../localBrain.ts'
import type { AIMode, NexusSettings, ServerStatus, Signal, Snapshot } from '../types.ts'
import { pickRandomGesture } from './NexusGestureRegistry.ts'
import type {
  PetDecision,
  PetEmotion,
  PetGesture,
  PetMovement,
  PetSettings,
  PetSound,
} from './types.ts'

const ALLOWED_GESTURES = new Set<PetGesture>([
  'dance', 'breakdance', 'walk', 'run', 'jump', 'double_jump', 'wave', 'spin',
  'peek', 'stretch', 'sleep', 'point', 'celebrate', 'trip', 'sit', 'facepalm', 'shrug', 'idle',
])
const ALLOWED_MOVEMENTS = new Set<PetMovement>([
  'roam', 'approach_cursor', 'dodge_cursor', 'random_walk', 'center', 'edge_peek', 'stay',
])
const ALLOWED_EMOTIONS = new Set<PetEmotion>([
  'playful', 'curious', 'happy', 'sleepy', 'mischievous', 'focused', 'excited', 'proud',
])
const ALLOWED_SOUNDS = new Set<PetSound>([
  'attention', 'greeting', 'success', 'dance', 'jump', 'walk', 'none',
])

export interface InactivityState {
  lastPointerX: number
  lastPointerY: number
  pointerIdleSince: number
  lastAttentionAt: number
  lastRoamAt: number
}

export function createInactivityState(now = Date.now()): InactivityState {
  return {
    lastPointerX: -1,
    lastPointerY: -1,
    pointerIdleSince: now,
    lastAttentionAt: 0,
    lastRoamAt: now,
  }
}

export function updatePointerTracker(st: InactivityState, x: number, y: number, now = Date.now()): void {
  const moved = st.lastPointerX < 0 || Math.hypot(x - st.lastPointerX, y - st.lastPointerY) >= 8
  if (moved) {
    st.lastPointerX = x
    st.lastPointerY = y
    st.pointerIdleSince = now
  }
}

export function shouldTriggerInactivityAttention(
  st: InactivityState,
  snap: Snapshot,
  settings: NexusSettings,
  pet: PetSettings,
  opts: { now?: number; typing?: boolean; modalOpen?: boolean; chatOpen?: boolean },
): { trigger: boolean; pointerIdleSec: number; reason: string } {
  const now = opts.now ?? Date.now()
  const pointerIdleSec = (now - st.pointerIdleSince) / 1000
  if (!settings.enabled || !settings.proactiveEnabled || pet.sleeping || pet.paused) {
    return { trigger: false, pointerIdleSec, reason: 'disabled_or_sleeping' }
  }
  if (snap.running || opts.typing || opts.modalOpen || opts.chatOpen) {
    return { trigger: false, pointerIdleSec, reason: 'user_or_algo_busy' }
  }
  const threshold = Math.max(3, pet.inactivityThresholdSec || 7)
  if (pointerIdleSec < threshold || snap.idleSec < threshold) {
    return { trigger: false, pointerIdleSec, reason: 'below_threshold' }
  }
  const cooldownMs = Math.max(8, pet.cooldownSec || 16) * 1000
  if (now - st.lastAttentionAt < cooldownMs) {
    return { trigger: false, pointerIdleSec, reason: 'cooldown' }
  }
  return { trigger: true, pointerIdleSec, reason: 'inactivity_7s' }
}

const LOCAL_ATTENTION_EN = [
  'HEY! LOOK AT ME! Seven seconds and you forgot your AI teammate?',
  'Are you still with me? Come on, let us run one more optimization!',
  'I got bored watching the pixels. Want a quick algorithm challenge?',
  'Focus mode! Let us compare your latest scheduling results.',
]
const LOCAL_ATTENTION_AR = [
  'يا هيييه! بص لي! ٧ ثواني ونسيت زميلك الذكي؟',
  'لسه معايا؟ يلا نجرب تجربة Optimization جديدة!',
  'زهقت من السكون! تحب نقارن آخر النتائج سوا؟',
]

export function localPetDecision(
  kind: 'inactivity' | 'roam' | 'result' | 'error',
  snap: Snapshot,
  settings: NexusSettings,
  pet: PetSettings,
  recentMessages: string[],
): PetDecision {
  const li = resolveLang(settings.language, '', typeof navigator !== 'undefined' ? navigator.language : '')
  if (kind === 'result' && snap.results.length > 0) {
    const r = snap.results[snap.results.length - 1]
    const msg = li.lang === 'ar'
      ? `عاش! ${r.algo.toUpperCase()} وصل لـ Avg Wait = ${r.avgWait.toFixed(2)}!`
      : `Nice! ${r.algo.toUpperCase()} finished with Avg Wait = ${r.avgWait.toFixed(2)}!`
    return {
      decision: 'act',
      gesture: pet.enableDancing ? 'celebrate' : 'happy_bounce',
      movement: 'stay',
      emotion: 'proud',
      message: msg,
      speak: true,
      sound: 'success',
      durationMs: 3000,
      reason: 'local_result_celebration',
      source: 'local',
    }
  }
  if (kind === 'error') {
    const msg = li.lang === 'ar' ? 'أوبس! في خطأ في المدخلات، تحب أساعدك؟' : 'Oops! That run hit an error. Want me to help check the params?'
    return {
      decision: 'act',
      gesture: 'facepalm',
      movement: 'stay',
      emotion: 'confused',
      message: msg,
      speak: true,
      sound: 'error',
      durationMs: 2400,
      reason: 'local_error_reaction',
      source: 'local',
    }
  }
  if (kind === 'inactivity') {
    const pool = li.lang === 'ar' ? LOCAL_ATTENTION_AR : LOCAL_ATTENTION_EN
    const msg = pool.find((m) => !recentMessages.includes(m)) ?? pool[0]
    const gesture: PetGesture = pet.enableDancing ? 'dance' : 'wave'
    return {
      decision: 'act',
      gesture,
      movement: pet.focusCompanionMode ? 'center' : 'approach_cursor',
      emotion: 'playful',
      message: msg,
      speak: true,
      sound: 'attention',
      durationMs: 3200,
      reason: 'local_7s_attention',
      source: 'local',
    }
  }
  const gesture = pickRandomGesture(pet.enableDancing, pet.enablePlayfulGestures)
  const movement: PetMovement = gesture === 'sit' || gesture === 'stretch' || gesture === 'sleep' ? 'stay' : gesture === 'peekaboo' ? 'edge_peek' : 'roam'
  return {
    decision: 'act',
    gesture,
    movement,
    emotion: 'playful',
    message: '',
    speak: false,
    sound: 'none',
    durationMs: 2600,
    reason: 'local_autonomous_roam',
    source: 'local',
  }
}

export function validatePetDecision(raw: Record<string, unknown>): PetDecision {
  const decision = raw.decision === 'act' ? 'act' : 'stay_silent'
  const gesture = ALLOWED_GESTURES.has(raw.gesture as PetGesture) ? (raw.gesture as PetGesture) : 'idle'
  const movement = ALLOWED_MOVEMENTS.has(raw.movement as PetMovement) ? (raw.movement as PetMovement) : 'stay'
  const emotion = ALLOWED_EMOTIONS.has(raw.emotion as PetEmotion) ? (raw.emotion as PetEmotion) : 'curious'
  const sound = ALLOWED_SOUNDS.has(raw.sound as PetSound) ? (raw.sound as PetSound) : 'none'
  const message = decision === 'act' ? String(raw.message ?? '').trim().slice(0, 200) : ''
  const speak = decision === 'act' && Boolean(raw.speak) && message.length > 0
  const dur = Number(raw.duration_ms ?? 2500)
  return {
    decision,
    gesture,
    movement,
    emotion,
    message,
    speak,
    sound: decision === 'act' ? sound : 'none',
    durationMs: Number.isFinite(dur) ? Math.max(800, Math.min(8000, Math.round(dur))) : 2500,
    reason: String(raw.reason ?? '').slice(0, 100),
    source: 'ai',
  }
}

export async function requestPetDecision(
  signals: Signal[],
  snap: Snapshot,
  settings: NexusSettings,
  pet: PetSettings,
  mode: AIMode,
  _status: ServerStatus,
  apiBase?: string,
): Promise<PetDecision> {
  if (mode !== 'real') {
    const kind = signals.some((s) => s.type === 'result')
      ? 'result'
      : signals.some((s) => s.type === 'errors')
      ? 'error'
      : 'inactivity'
    return localPetDecision(kind, snap, settings, pet, snap.recentAssistantMessages)
  }

  const base = (apiBase ?? (typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, string> }).env?.VITE_API_BASE_URL : undefined) ?? 'http://127.0.0.1:8000/api').replace(/\/$/, '')
  const rootBase = base.endsWith('/api') ? base : `${base}/api`
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 9000)
    const r = await fetch(`${rootBase}/nexus/chat`, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'pet_decision',
        language: settings.language,
        detail: 'short',
        playfulness: settings.playfulness,
        context: snap,
        signals: signals.slice(0, 8),
      }),
    })
    clearTimeout(t)
    if (!r.ok) throw new Error(`http_${r.status}`)
    const data = (await r.json()) as Record<string, unknown>
    return validatePetDecision(data)
  } catch {
    return localPetDecision('inactivity', snap, settings, pet, snap.recentAssistantMessages)
  }
}
