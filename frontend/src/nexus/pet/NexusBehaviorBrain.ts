// NexusBehaviorBrain: priority state machine, 7-second pointer inactivity session tracking,
// event-ID deduplication, cooldowns, runtime diagnostics, and Gemini/Local decision engine.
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

export type DiagnosticKind =
  | 'inactivity_created'
  | 'ai_requested'
  | 'ai_accepted'
  | 'ai_rejected'
  | 'gesture_started'
  | 'gesture_completed'
  | 'speech_started'
  | 'speech_completed'
  | 'duplicate_rejected'
  | 'cooldown_active'
  | 'speech_replay_prevented'

export interface DiagnosticEntry {
  ts: number
  kind: DiagnosticKind
  detail: string
}

export interface InactivityState {
  sessionId: number
  sessionHandled: boolean
  lastPointerX: number
  lastPointerY: number
  pointerIdleSince: number
  lastAttentionAt: number
  lastAiDecisionAt: number
  lastRoamAt: number
  handledEventIds: string[]
  recentMessageTimes: Record<string, number>
  diagnostics: DiagnosticEntry[]
}

const MAX_EVENT_HISTORY = 50
const MAX_DIAGNOSTICS = 60

export function createInactivityState(now = Date.now()): InactivityState {
  return {
    sessionId: 1,
    sessionHandled: false,
    lastPointerX: -1,
    lastPointerY: -1,
    pointerIdleSince: now,
    lastAttentionAt: 0,
    lastAiDecisionAt: 0,
    lastRoamAt: now,
    handledEventIds: [],
    recentMessageTimes: {},
    diagnostics: [],
  }
}

export function recordDiagnostic(st: InactivityState, kind: DiagnosticKind, detail: string, now = Date.now()): void {
  st.diagnostics.push({ ts: now, kind, detail: detail.slice(0, 100) })
  if (st.diagnostics.length > MAX_DIAGNOSTICS) st.diagnostics.shift()
}

export function markUserActivity(st: InactivityState, now = Date.now()): void {
  st.pointerIdleSince = now
  if (st.sessionHandled) {
    st.sessionId += 1
    st.sessionHandled = false
  }
}

export function updatePointerTracker(st: InactivityState, x: number, y: number, now = Date.now()): void {
  const moved = st.lastPointerX < 0 || Math.hypot(x - st.lastPointerX, y - st.lastPointerY) >= 8
  if (moved) {
    st.lastPointerX = x
    st.lastPointerY = y
    markUserActivity(st, now)
  }
}

export function tryAcceptEvent(st: InactivityState, eventId: string, now = Date.now()): boolean {
  if (st.handledEventIds.includes(eventId)) {
    recordDiagnostic(st, 'duplicate_rejected', eventId, now)
    return false
  }
  st.handledEventIds.push(eventId)
  if (st.handledEventIds.length > MAX_EVENT_HISTORY) st.handledEventIds.shift()
  return true
}

export function canSpeakMessage(st: InactivityState, msg: string, pet: PetSettings, now = Date.now()): boolean {
  const key = msg.trim().toLowerCase()
  if (!key) return false
  const prev = st.recentMessageTimes[key]
  const sameMsgMs = Math.max(10, pet.sameMessageCooldownSec || 120) * 1000
  if (prev !== undefined && now - prev < sameMsgMs) {
    recordDiagnostic(st, 'cooldown_active', `same_msg:${key.slice(0, 32)}`, now)
    return false
  }
  return true
}

export function markMessageSpoken(st: InactivityState, msg: string, now = Date.now()): void {
  const key = msg.trim().toLowerCase()
  if (!key) return
  st.recentMessageTimes[key] = now
  const keys = Object.keys(st.recentMessageTimes)
  if (keys.length > 30) delete st.recentMessageTimes[keys[0]]
}

export function shouldTriggerInactivityAttention(
  st: InactivityState,
  snap: Snapshot,
  settings: NexusSettings,
  pet: PetSettings,
  opts: { now?: number; typing?: boolean; modalOpen?: boolean; chatOpen?: boolean },
): { trigger: boolean; eventId: string; pointerIdleSec: number; reason: string } {
  const now = opts.now ?? Date.now()
  const pointerIdleSec = (now - st.pointerIdleSince) / 1000
  const eventId = `inactivity_s${st.sessionId}`

  if (!settings.enabled || !settings.proactiveEnabled || pet.sleeping || pet.paused) {
    return { trigger: false, eventId, pointerIdleSec, reason: 'disabled_or_sleeping' }
  }
  if (snap.running || opts.typing || opts.modalOpen || opts.chatOpen) {
    return { trigger: false, eventId, pointerIdleSec, reason: 'user_or_algo_busy' }
  }
  if (st.sessionHandled) {
    return { trigger: false, eventId, pointerIdleSec, reason: 'session_already_handled' }
  }
  const threshold = Math.max(3, pet.inactivityThresholdSec || 7)
  if (pointerIdleSec < threshold || snap.idleSec < threshold) {
    return { trigger: false, eventId, pointerIdleSec, reason: 'below_threshold' }
  }
  const cooldownMs = Math.max(15, pet.cooldownSec || 45) * 1000
  if (st.lastAttentionAt > 0 && now - st.lastAttentionAt < cooldownMs) {
    recordDiagnostic(st, 'cooldown_active', `attention_cooldown:${Math.round((cooldownMs - (now - st.lastAttentionAt)) / 1000)}s`, now)
    return { trigger: false, eventId, pointerIdleSec, reason: 'cooldown' }
  }
  return { trigger: true, eventId, pointerIdleSec, reason: 'inactivity_7s' }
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
  eventId?: string,
): PetDecision {
  const li = resolveLang(settings.language, '', typeof navigator !== 'undefined' ? navigator.language : '')
  if (kind === 'result' && snap.results.length > 0) {
    const r = snap.results[snap.results.length - 1]
    const msg = li.lang === 'ar'
      ? `عاش! ${r.algo.toUpperCase()} وصل لـ Avg Wait = ${r.avgWait.toFixed(2)}!`
      : `Nice! ${r.algo.toUpperCase()} finished with Avg Wait = ${r.avgWait.toFixed(2)}!`
    return {
      eventId,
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
      eventId,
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
      eventId,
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
    eventId,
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

export function validatePetDecision(raw: Record<string, unknown>, eventId?: string): PetDecision {
  const decision = raw.decision === 'act' ? 'act' : 'stay_silent'
  const gesture = ALLOWED_GESTURES.has(raw.gesture as PetGesture) ? (raw.gesture as PetGesture) : 'idle'
  const movement = ALLOWED_MOVEMENTS.has(raw.movement as PetMovement) ? (raw.movement as PetMovement) : 'stay'
  const emotion = ALLOWED_EMOTIONS.has(raw.emotion as PetEmotion) ? (raw.emotion as PetEmotion) : 'curious'
  const sound = ALLOWED_SOUNDS.has(raw.sound as PetSound) ? (raw.sound as PetSound) : 'none'
  const message = decision === 'act' ? String(raw.message ?? '').trim().slice(0, 200) : ''
  const speak = decision === 'act' && Boolean(raw.speak) && message.length > 0
  const dur = Number(raw.duration_ms ?? 2500)
  return {
    eventId,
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
  eventId: string,
  signals: Signal[],
  snap: Snapshot,
  settings: NexusSettings,
  pet: PetSettings,
  mode: AIMode,
  _status: ServerStatus,
  tracker?: InactivityState,
  apiBase?: string,
): Promise<PetDecision> {
  const now = Date.now()
  const kind = signals.some((s) => s.type === 'result')
    ? 'result'
    : signals.some((s) => s.type === 'errors')
    ? 'error'
    : 'inactivity'

  if (mode !== 'real') {
    return localPetDecision(kind, snap, settings, pet, snap.recentAssistantMessages, eventId)
  }

  const aiCdMs = Math.max(5, pet.aiDecisionCooldownSec || 20) * 1000
  if (tracker && tracker.lastAiDecisionAt > 0 && now - tracker.lastAiDecisionAt < aiCdMs) {
    recordDiagnostic(tracker, 'cooldown_active', `ai_decision_cooldown:${eventId}`, now)
    return {
      eventId,
      decision: 'stay_silent',
      gesture: 'idle',
      movement: 'stay',
      emotion: 'curious',
      message: '',
      speak: false,
      sound: 'none',
      durationMs: 1000,
      reason: 'ai_decision_cooldown',
      source: 'ai',
    }
  }

  if (tracker) {
    tracker.lastAiDecisionAt = now
    recordDiagnostic(tracker, 'ai_requested', eventId, now)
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
    return validatePetDecision(data, eventId)
  } catch {
    return localPetDecision(kind, snap, settings, pet, snap.recentAssistantMessages, eventId)
  }
}
