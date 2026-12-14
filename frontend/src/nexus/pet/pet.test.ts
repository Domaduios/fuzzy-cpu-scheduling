import assert from 'node:assert/strict'
import test from 'node:test'
import { NexusContextStore } from '../context.ts'
import { DEFAULT_SETTINGS } from '../memory.ts'
import {
  getSpeechLifecycleState,
  resetSpeechLifecycleForTests,
  startPetSpeech,
  stopPetSpeech,
  unlockPetAudio,
} from './NexusAudioController.ts'
import {
  canSpeakMessage,
  createInactivityState,
  localPetDecision,
  markMessageSpoken,
  markUserActivity,
  shouldTriggerInactivityAttention,
  tryAcceptEvent,
  updatePointerTracker,
  validatePetDecision,
} from './NexusBehaviorBrain.ts'
import { getGestureSpec, pickRandomGesture } from './NexusGestureRegistry.ts'
import { computeSafeBounds, NexusMovementEngine } from './NexusMovementEngine.ts'
import { DEFAULT_PET_SETTINGS } from './NexusPetController.ts'

test('NexusMovementEngine keeps robot inside safe viewport bounds across roam, jump, and resize', () => {
  const engine = new NexusMovementEngine(1200, 800, 'md', 'full')
  engine.setAction('run', 'roam', 'playful', 2000, { x: 600, y: 400 }, 1.2, 'full')
  for (let i = 0; i < 60; i++) engine.step(0.03, i * 30, false)
  assert.ok(engine.pose.x >= engine.bounds.minX && engine.pose.x <= engine.bounds.maxX)
  assert.ok(engine.pose.y >= engine.bounds.minY && engine.pose.y <= engine.bounds.maxY)

  engine.triggerJump(true)
  for (let i = 0; i < 40; i++) engine.step(0.03, 2000 + i * 30, false)
  assert.ok(engine.pose.y <= engine.bounds.maxY)

  engine.resize(390, 844, 'sm', 'bottom')
  const b = computeSafeBounds(390, 844, 'sm', 'bottom')
  assert.ok(engine.pose.x >= b.minX && engine.pose.x <= b.maxX)
  assert.ok(engine.pose.y >= b.minY && engine.pose.y <= b.maxY)
})

test('NexusMovementEngine moves away from active input rectangles', () => {
  const engine = new NexusMovementEngine(1280, 800, 'md', 'full')
  engine.pose.x = 300
  engine.pose.y = 300
  const moved = engine.evadeRect({ left: 260, top: 260, right: 540, bottom: 340 }, 'md')
  assert.equal(moved, true)
  assert.ok(engine.target !== null)
})

test('7s inactivity triggers once per session; stationary pointer for 60s never repeats until new user activity', () => {
  let now = 10000
  const store = new NexusContextStore(() => now)
  const tracker = createInactivityState(now)
  updatePointerTracker(tracker, 200, 200, now)

  // Below 7s
  now += 5000
  let res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, false)
  assert.equal(res.reason, 'below_threshold')

  // At 8s: triggers once
  now += 3000
  res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, true)
  assert.equal(res.eventId, 'inactivity_s1')
  tracker.sessionHandled = true
  tracker.lastAttentionAt = now

  // Stationary for another 60s: still same session -> must NOT repeat
  now += 60000
  res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, false)
  assert.equal(res.reason, 'session_already_handled')

  // Meaningful new user activity resets sessionId -> s2
  markUserActivity(tracker, now)
  store.touch()
  assert.equal(tracker.sessionId, 2)
  assert.equal(tracker.sessionHandled, false)

  // Wait 8s after new activity -> new event s2 allowed (60s > 45s cooldown)
  now += 8000
  res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, true)
  assert.equal(res.eventId, 'inactivity_s2')
})

test('Duplicate event IDs and same-message cooldown prevent repeated speech or AI handling', () => {
  let now = 50000
  const tracker = createInactivityState(now)
  assert.equal(tryAcceptEvent(tracker, 'inactivity_s1', now), true)
  assert.equal(tryAcceptEvent(tracker, 'inactivity_s1', now), false)
  assert.ok(tracker.diagnostics.some((d) => d.kind === 'duplicate_rejected'))

  assert.equal(canSpeakMessage(tracker, 'HEY! LOOK AT ME!', DEFAULT_PET_SETTINGS, now), true)
  markMessageSpoken(tracker, 'HEY! LOOK AT ME!', now)
  now += 30000
  assert.equal(canSpeakMessage(tracker, 'hey! look at me!', DEFAULT_PET_SETTINGS, now), false)
  now += 100000
  assert.equal(canSpeakMessage(tracker, 'HEY! LOOK AT ME!', DEFAULT_PET_SETTINGS, now), true)
})

test('Disabled proactive behavior and muted speech stay silent; speech lifecycle cancels cleanly', () => {
  const now = 20000
  const store = new NexusContextStore(() => now - 10000)
  const tracker = createInactivityState(now - 10000)
  const disabled = shouldTriggerInactivityAttention(tracker, store.snapshot(), { ...DEFAULT_SETTINGS, proactiveEnabled: false }, DEFAULT_PET_SETTINGS, { now })
  assert.equal(disabled.trigger, false)
  assert.equal(disabled.reason, 'disabled_or_sleeping')

  resetSpeechLifecycleForTests()
  const muted = startPetSpeech({ eventId: 'e1', text: 'Hello', enabled: true, masterMute: true, volume: 0.5, lang: 'en' })
  assert.equal(muted.started, false)
  assert.equal(muted.reason, 'muted_or_disabled')

  // Simulate speechSynthesis in Node test environment
  unlockPetAudio()
  const origWin = globalThis.window
  let spokenCount = 0
  ;(globalThis as unknown as { window: unknown }).window = {
    speechSynthesis: {
      speak: (u: { onstart?: () => void; onend?: () => void }) => {
        spokenCount++
        u.onstart?.()
      },
      cancel: () => {},
    },
  }
  ;(globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
    text: string
    lang = 'en-US'
    volume = 1
    rate = 1
    pitch = 1
    constructor(t: string) { this.text = t }
  }

  const s1 = startPetSpeech({ eventId: 'evt_speech_1', text: 'Hi there!', enabled: true, masterMute: false, volume: 0.5, lang: 'en' })
  assert.equal(s1.started, true)
  assert.equal(spokenCount, 1)
  assert.equal(getSpeechLifecycleState().state, 'speaking')

  // Duplicate event ID cannot replay while speaking or after completion
  const sDup = startPetSpeech({ eventId: 'evt_speech_1', text: 'Hi there!', enabled: true, masterMute: false, volume: 0.5, lang: 'en' })
  assert.equal(sDup.started, false)
  assert.equal(spokenCount, 1)

  stopPetSpeech()
  assert.equal(getSpeechLifecycleState().state, 'cancelled')
  const sAfter = startPetSpeech({ eventId: 'evt_speech_1', text: 'Hi there!', enabled: true, masterMute: false, volume: 0.5, lang: 'en' })
  assert.equal(sAfter.started, false)
  assert.equal(sAfter.reason, 'duplicate_event_id')

  ;(globalThis as unknown as { window: unknown }).window = origWin
})

test('validatePetDecision sanitizes unknown gestures/movements/sounds and clamps duration', () => {
  const d = validatePetDecision({
    decision: 'act',
    gesture: 'hack_browser',
    movement: 'teleport',
    emotion: 'angry_evil',
    sound: 'boom',
    message: 'Check out ACO!',
    speak: true,
    duration_ms: 999999,
  }, 'evt_v1')
  assert.equal(d.eventId, 'evt_v1')
  assert.equal(d.decision, 'act')
  assert.equal(d.gesture, 'idle')
  assert.equal(d.movement, 'stay')
  assert.equal(d.emotion, 'curious')
  assert.equal(d.sound, 'none')
  assert.equal(d.durationMs, 8000)
})

test('NexusGestureRegistry and localPetDecision honor dance/playful settings', () => {
  assert.equal(getGestureSpec('breakdance').isDance, true)
  const g = pickRandomGesture(false, false)
  assert.notEqual(g, 'dance')
  assert.notEqual(g, 'breakdance')
  const store = new NexusContextStore()
  const d = localPetDecision('inactivity', store.snapshot(), DEFAULT_SETTINGS, { ...DEFAULT_PET_SETTINGS, enableDancing: false }, [], 'evt_l1')
  assert.equal(d.gesture, 'wave')
  assert.equal(d.source, 'local')
  assert.equal(d.eventId, 'evt_l1')
})
