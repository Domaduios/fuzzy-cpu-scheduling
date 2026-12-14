// NEXUS-7 server-side AI provider (Vercel Function). Mirrors backend/app/api/nexus.py.
// API keys come ONLY from server environment variables and are never sent to the browser.
// Routes (via vercel.json rewrite): GET /api/nexus/status, POST /api/nexus/chat
/* eslint-disable @typescript-eslint/no-explicit-any */

const MOODS = ['happy', 'curious', 'confused', 'warning', 'celebrating', 'thinking', 'speaking', 'waiting']
const PET_GESTURES = ['dance', 'breakdance', 'walk', 'run', 'jump', 'double_jump', 'wave', 'spin', 'peek', 'stretch', 'sleep', 'point', 'celebrate', 'trip', 'sit', 'facepalm', 'shrug', 'idle']
const PET_MOVEMENTS = ['roam', 'approach_cursor', 'dodge_cursor', 'random_walk', 'center', 'edge_peek', 'stay']
const PET_EMOTIONS = ['playful', 'curious', 'happy', 'sleepy', 'mischievous', 'focused', 'excited', 'proud']
const PET_SOUNDS = ['attention', 'greeting', 'success', 'dance', 'jump', 'walk', 'none']
const MAX_CONTEXT_CHARS = 14000
const recent: number[] = []

const SYSTEM_PROMPT = `You are NEXUS-7, the AI teammate inside AetherSched AI, a university project (AI312 Computational Intelligence) that
combines CPU scheduling (FCFS, Priority, Mamdani Fuzzy), metaheuristic optimizers (GA, PSO, ACO) that minimise Average Waiting Time on a
non-preemptive single CPU, and an ANN (scikit-learn MLPRegressor on Delve cpu_act, predicting CPU user-mode utilisation).

PERSONALITY: playful, a little cheeky and attention-seeking, but always technically correct and kind. Playfulness level is given as 0-100.
RULES:
- Use ONLY facts present in the JSON \`context\` (page, parameters, results, saved runs, events). Never invent numbers, runs or improvements.
  Say an improvement only if the numbers in context confirm it. If data is missing, say so.
- Answer in the user's language: language=en -> English; ar -> Modern Standard Arabic; ar-eg -> Egyptian Arabic; auto -> mirror the user's last message.
- detail=short -> at most 3 sentences; detail=detailed -> structured explanation with formulas when useful.
- Explain algorithms correctly (GA: OX1 crossover, swap mutation, elitism; PSO: random-key encoding, velocity, personal/global best;
  ACO: pheromone, heuristic eta=1/max(1,burst+0.25*arrival), evaporation, transition probability; Fuzzy: membership, 9 rules, centroid;
  ANN: StandardScaler fit on train only, MLPRegressor 21->64->32->1, MAE/MSE/RMSE/R2). The ANN predicts CPU utilisation; it does not schedule.
- Never ask for or repeat secrets. Keep answers concise.
`

const PROACTIVE_SUFFIX = `
MODE=proactive. You were not asked anything; behavioural \`signals\` triggered this check. Decide whether interrupting the user is worthwhile
right now. Staying silent is a perfectly good decision when nothing useful or fun can be said, or when the user seems focused.
Reply with ONLY a JSON object: {"speak": true|false, "message": "<=220 chars, in the right language>", "mood": "<one of: ${MOODS.join(', ')}>"}.
Do not repeat anything listed in context.recentAssistantMessages. Base every claim on context facts.
`

const PET_DECISION_SUFFIX = `
MODE=pet_decision. You control an autonomous Shimeji-style AI robot pet (NEXUS-7) roaming inside the website viewport.
Reply with ONLY a JSON object:
{
  "decision": "act" | "stay_silent",
  "gesture": "<one of: ${PET_GESTURES.join(', ')}>",
  "movement": "<one of: ${PET_MOVEMENTS.join(', ')}>",
  "emotion": "<one of: ${PET_EMOTIONS.join(', ')}>",
  "message": "<=180 chars in the user's language>",
  "speak": true | false,
  "sound": "<one of: ${PET_SOUNDS.join(', ')}>",
  "duration_ms": 2500,
  "reason": "<short reason <=80 chars>"
}
Do not repeat recentAssistantMessages. Never invent scheduling/ANN numbers not in context.
`

function providerInfo() {
  const env = process.env
  const provider = (env.NEXUS_AI_PROVIDER || 'gemini').toLowerCase()
  if (provider === 'openai_compatible') {
    return { provider, model: env.NEXUS_OPENAI_MODEL || '', configured: Boolean(env.NEXUS_OPENAI_BASE_URL && env.NEXUS_OPENAI_API_KEY) }
  }
  return { provider: 'gemini', model: env.NEXUS_GEMINI_MODEL || 'gemini-3.5-flash-lite', configured: Boolean(env.GEMINI_API_KEY) }
}

async function callProvider(system: string, messages: { role: string; content: string }[], jsonMode: boolean): Promise<string> {
  const env = process.env
  const info = providerInfo()
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 25000)
  try {
    if (info.provider === 'openai_compatible') {
      const base = String(env.NEXUS_OPENAI_BASE_URL).replace(/\/$/, '')
      const r = await fetch(`${base}/chat/completions`, {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.NEXUS_OPENAI_API_KEY}` },
        body: JSON.stringify({ model: env.NEXUS_OPENAI_MODEL, temperature: 0.8, max_tokens: 700, messages: [{ role: 'system', content: system }, ...messages] }),
      })
      if (!r.ok) throw new Error('provider_http')
      const d: any = await r.json()
      return String(d.choices[0].message.content)
    }
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${info.model}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': String(env.GEMINI_API_KEY) },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] })),
        generationConfig: { temperature: 0.8, maxOutputTokens: 700, ...(jsonMode ? { responseMimeType: 'application/json' } : {}) },
      }),
    })
    if (!r.ok) throw new Error('provider_http')
    const d: any = await r.json()
    return String(d.candidates[0].content.parts[0].text)
  } finally {
    clearTimeout(timer)
  }
}

function parseProactive(text: string) {
  const m = text.match(/\{[\s\S]*\}/)
  let obj: any = {}
  try { obj = m ? JSON.parse(m[0]) : {} } catch { obj = {} }
  const message = String(obj.message ?? '').trim()
  const speak = Boolean(obj.speak) && message.length > 0
  return { speak, text: speak ? message.slice(0, 260) : '', mood: MOODS.includes(obj.mood) ? obj.mood : 'curious' }
}

function parsePetDecision(text: string) {
  const m = text.match(/\{[\s\S]*\}/)
  let obj: any = {}
  try { obj = m ? JSON.parse(m[0]) : {} } catch { obj = {} }
  const decision = obj.decision === 'act' ? 'act' : 'stay_silent'
  const gesture = PET_GESTURES.includes(obj.gesture) ? obj.gesture : 'idle'
  const movement = PET_MOVEMENTS.includes(obj.movement) ? obj.movement : 'stay'
  const emotion = PET_EMOTIONS.includes(obj.emotion) ? obj.emotion : 'curious'
  const sound = PET_SOUNDS.includes(obj.sound) ? obj.sound : 'none'
  const message = decision === 'act' ? String(obj.message ?? '').trim().slice(0, 200) : ''
  const speak = decision === 'act' && Boolean(obj.speak) && message.length > 0
  const rawDur = Number(obj.duration_ms ?? 2500)
  const duration_ms = Number.isFinite(rawDur) ? Math.max(800, Math.min(8000, Math.round(rawDur))) : 2500
  return { decision, gesture, movement, emotion, message, speak, sound: decision === 'act' ? sound : 'none', duration_ms, reason: String(obj.reason ?? '').slice(0, 100) }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store')
  const action = String(req.query?.action ?? '')
  const info = providerInfo()
  if (action === 'status') {
    return res.status(200).json({ configured: info.configured, provider: info.provider, model: info.configured ? info.model : null })
  }
  if (action !== 'chat' || req.method !== 'POST') return res.status(404).json({ detail: 'not_found' })
  if (!info.configured) return res.status(503).json({ detail: 'ai_not_configured' })

  const now = Date.now()
  while (recent.length && now - recent[0] > 60000) recent.shift()
  if (recent.length >= 40) return res.status(429).json({ detail: 'rate_limited' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}
  const ctx = JSON.stringify(body.context ?? {})
  if (ctx.length > MAX_CONTEXT_CHARS) return res.status(413).json({ detail: 'context_too_large' })
  recent.push(now)

  const proactive = body.mode === 'proactive'
  const petMode = body.mode === 'pet_decision'
  const history = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
    .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m: any) => ({ role: m.role, content: String(m.content ?? '').slice(0, 2000) }))
  const lang = ['auto', 'en', 'ar', 'ar-eg'].includes(body.language) ? body.language : 'auto'
  const detail = body.detail === 'detailed' ? 'detailed' : 'short'
  const play = Math.max(0, Math.min(100, Number(body.playfulness ?? 60) || 0))
  let header = `language=${lang} detail=${detail} playfulness=${play}\ncontext=${ctx}`
  if (proactive || petMode) header += `\nsignals=${JSON.stringify((body.signals ?? []).slice(0, 8))}`
  const msgs = [{ role: 'user', content: header }, ...history]
  if (msgs[msgs.length - 1].role === 'assistant' || msgs.length === 1) msgs.push({ role: 'user', content: (proactive || petMode) ? 'Decide now.' : 'Hello.' })
  try {
    const suffix = proactive ? PROACTIVE_SUFFIX : petMode ? PET_DECISION_SUFFIX : ''
    const text = await callProvider(SYSTEM_PROMPT + suffix, msgs, proactive || petMode)
    const base = { ok: true, provider: info.provider, model: info.model }
    if (proactive) return res.status(200).json({ ...base, ...parseProactive(text) })
    if (petMode) return res.status(200).json({ ...base, ...parsePetDecision(text) })
    return res.status(200).json({ ...base, text: text.trim(), speak: true, mood: 'speaking' })
  } catch {
    return res.status(502).json({ detail: 'ai_provider_error' }) // never log content or keys
  }
}
