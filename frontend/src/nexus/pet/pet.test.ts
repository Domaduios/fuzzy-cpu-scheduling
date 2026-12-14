import assert from 'node:assert/strict'
import test from 'node:test'
import { NexusContextStore } from '../context.ts'
import { DEFAULT_SETTINGS } from '../memory.ts'
import {
  createInactivityState,
  localPetDecision,
  shouldTriggerInactivityAttention,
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

test('7-second pointer inactivity triggers only when user and algorithm are not busy', () => {
  let now = 10000
  const store = new NexusContextStore(() => now)
  const tracker = createInactivityState(now)
  updatePointerTracker(tracker, 200, 200, now)

  // At 5s: below 7s threshold
  now += 5000
  let res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, false)
  assert.equal(res.reason, 'below_threshold')

  // At 8s: triggers
  now += 3000
  res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, true)
  assert.equal(res.reason, 'inactivity_7s')

  // Blocked while algorithm is running
  store.recordRunStart('aco')
  res = shouldTriggerInactivityAttention(tracker, store.snapshot(), DEFAULT_SETTINGS, DEFAULT_PET_SETTINGS, { now })
  assert.equal(res.trigger, false)
  assert.equal(res.reason, 'user_or_algo_busy')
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
  })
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
  const d = localPetDecision('inactivity', store.snapshot(), DEFAULT_SETTINGS, { ...DEFAULT_PET_SETTINGS, enableDancing: false }, [])
  assert.equal(d.gesture, 'wave')
  assert.equal(d.source, 'local')
})
