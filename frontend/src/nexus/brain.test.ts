import assert from 'node:assert/strict'
import test from 'node:test'
import { computeAIMode } from './brain.ts'
import { NexusContextStore } from './context.ts'
import { analyzeResult, localAnswer, localProactive, resolveLang } from './localBrain.ts'
import { clearConversation, DEFAULT_SETTINGS, loadConversation, loadSettings, resetAssistantMemory, saveConversation, saveSettings, type KV } from './memory.ts'
import { createEngineState, evaluateSignals } from './proactive.ts'

function memKV(): KV {
  const m = new Map<string, string>()
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v) },
    removeItem: (k) => { m.delete(k) },
  }
}

test('NexusMemory persists settings, respects memory opt-out, and resets cleanly', () => {
  const kv = memKV()
  const s = { ...DEFAULT_SETTINGS, language: 'ar-eg' as const, playfulness: 85 }
  saveSettings(s, kv)
  assert.equal(loadSettings(kv).language, 'ar-eg')

  saveConversation([{ id: 1, role: 'user', content: 'hi', ts: 1 }], s, kv)
  assert.equal(loadConversation(s, kv).length, 1)

  const noMem = { ...s, memoryEnabled: false }
  saveConversation([{ id: 1, role: 'user', content: 'hi', ts: 1 }], noMem, kv)
  assert.equal(loadConversation(noMem, kv).length, 0)

  clearConversation(kv)
  const reset = resetAssistantMemory(kv)
  assert.equal(reset.language, 'auto')
  assert.equal(reset.aiEnabled, false)
})

test('NexusContextStore tracks param churn, errors, and strips sensitive keys', () => {
  let now = 1000
  const ctx = new NexusContextStore(() => now)
  ctx.setRoute('/aco')
  ctx.setPage({ page: 'aco', title: 'ACO Lab', params: { alpha: 1.0, apiKey: 'SECRET_123' } })
  for (let i = 1; i <= 4; i++) {
    now += 500
    ctx.setPage({ page: 'aco', title: 'ACO Lab', params: { alpha: 1.0 + i * 0.2, apiKey: 'SECRET_123' } })
  }
  const snap = ctx.snapshot()
  assert.equal(snap.page, 'aco')
  assert.equal(snap.counts.paramChanges60s, 4)
  assert.equal('apiKey' in snap.params, false)
})

test('NexusProactiveEngine enforces opt-out, running/modal guards, cooldown, and detects signals', () => {
  let now = 100_000
  const ctx = new NexusContextStore(() => now)
  ctx.setRoute('/ga')
  ctx.setPage({ page: 'ga', title: 'GA Lab', params: { mutationProb: 0.01 } })
  const st = createEngineState()

  // Disabled opt-out
  let ev = evaluateSignals(ctx.snapshot(), { ...DEFAULT_SETTINGS, proactiveEnabled: false }, st, { now })
  assert.equal(ev.shouldCheck, false)
  assert.equal(ev.reason, 'proactive_disabled')

  // Modal busy
  ev = evaluateSignals(ctx.snapshot(), DEFAULT_SETTINGS, st, { now, modalOpen: true })
  assert.equal(ev.shouldCheck, false)
  assert.equal(ev.reason, 'ui_busy')

  // Idle signal after 30s
  now += 30_000
  ev = evaluateSignals(ctx.snapshot(), DEFAULT_SETTINGS, st, { now })
  assert.equal(ev.shouldCheck, true)
  assert.equal(ev.signals[0].type, 'idle')

  // Cooldown blocks immediate second trigger
  st.lastSpokeAt = now
  now += 5_000
  ev = evaluateSignals(ctx.snapshot(), DEFAULT_SETTINGS, st, { now })
  assert.equal(ev.shouldCheck, false)
  assert.equal(ev.reason, 'cooldown_active')
})

test('localBrain compares real results honestly and answers in English & Arabic', () => {
  let now = 1000
  const ctx = new NexusContextStore(() => now)
  ctx.setRoute('/ga')
  ctx.recordResult({ algo: 'ga', config: { populationSize: 40 }, avgWait: 32.0, fitness: 0.0303 })
  now += 2000
  ctx.recordResult({ algo: 'ga', config: { populationSize: 60 }, avgWait: 30.42, fitness: 0.0318 })

  const en = analyzeResult(ctx.snapshot(), resolveLang('en'))
  assert.match(en, /better than your previous GA run/i)
  assert.match(en, /30\.42/)

  const ar = localAnswer('اشرح الطفرة', ctx.snapshot(), resolveLang('ar'), 'short')
  assert.match(ar, /طفرة/)

  const eg = localProactive([{ type: 'idle', facts: { idleSec: 35 } }], ctx.snapshot(), resolveLang('ar-eg'), 80, new Set())
  assert.equal(eg.speak, true)
})

test('computeAIMode never fakes real AI when unconfigured or opted out', () => {
  assert.equal(computeAIMode(DEFAULT_SETTINGS, { reachable: true, configured: true, provider: 'gemini', model: 'm' }), 'local')
  assert.equal(computeAIMode({ ...DEFAULT_SETTINGS, aiEnabled: true }, { reachable: true, configured: false, provider: 'gemini', model: null }), 'unavailable')
  assert.equal(computeAIMode({ ...DEFAULT_SETTINGS, aiEnabled: true }, { reachable: true, configured: true, provider: 'gemini', model: 'm' }), 'real')
})
