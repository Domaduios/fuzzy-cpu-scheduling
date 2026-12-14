// NexusBrain: connects to the server-side /api/nexus/* endpoints when real AI is enabled & configured,
// and cleanly distinguishes Real AI Mode, Local Assistant Mode (non-LLM), and AI Unavailable.
import { localAnswer, localProactive, resolveLang } from './localBrain.ts'
import type { EngineState } from './proactive.ts'
import type { AIMode, ChatMsg, NexusMood, NexusSettings, ProactiveReply, ServerStatus, Signal, Snapshot } from './types.ts'

export interface BrainReply {
  text: string
  mood: NexusMood
  source: 'ai' | 'local'
  mode: AIMode
  provider?: string | null
  model?: string | null
  note?: string
}

export async function fetchServerStatus(apiBase = ''): Promise<ServerStatus> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 3000)
    const res = await fetch(`${apiBase}/api/nexus/status`, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return { reachable: false, configured: false, provider: null, model: null }
    const d = (await res.json()) as { configured?: boolean; provider?: string; model?: string | null }
    return { reachable: true, configured: Boolean(d.configured), provider: d.provider ?? null, model: d.model ?? null }
  } catch {
    return { reachable: false, configured: false, provider: null, model: null }
  }
}

export function computeAIMode(settings: NexusSettings, status: ServerStatus): AIMode {
  if (!settings.aiEnabled) return 'local'
  if (status.reachable && status.configured) return 'real'
  return 'unavailable'
}

export async function askNexusBrain(
  question: string,
  history: ChatMsg[],
  snap: Snapshot,
  settings: NexusSettings,
  status: ServerStatus,
  apiBase = '',
): Promise<BrainReply> {
  const mode = computeAIMode(settings, status)
  const li = resolveLang(settings.language, question, typeof navigator !== 'undefined' ? navigator.language : '')

  if (mode === 'real') {
    try {
      const payload = {
        mode: 'chat',
        language: settings.language,
        detail: settings.detail,
        playfulness: settings.playfulness,
        messages: [...history.slice(-10).map((m) => ({ role: m.role, content: m.content })), { role: 'user', content: question }],
        context: snap,
      }
      const res = await fetch(`${apiBase}/api/nexus/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const d = (await res.json()) as { text?: string; mood?: NexusMood; provider?: string; model?: string }
        if (d.text) {
          return {
            text: d.text,
            mood: d.mood ?? 'speaking',
            source: 'ai',
            mode: 'real',
            provider: d.provider ?? status.provider,
            model: d.model ?? status.model,
          }
        }
      }
    } catch {
      // Fall through cleanly to honest unavailable notice + local assistant answer
    }
    const local = localAnswer(question, snap, li, settings.detail)
    return {
      text: local,
      mood: 'warning',
      source: 'local',
      mode: 'unavailable',
      note: li.lang === 'ar' ? 'تعذّر الاتصال بمزوّد الذكاء الاصطناعي — هذا رد المساعد المحلي (ليس LLM).' : 'Real AI request failed — answered by Local Assistant (not an LLM).',
    }
  }

  const local = localAnswer(question, snap, li, settings.detail)
  if (mode === 'unavailable') {
    return {
      text: local,
      mood: 'speaking',
      source: 'local',
      mode: 'unavailable',
      note: li.lang === 'ar'
        ? 'الذكاء الاصطناعي الحقيقي غير مُهيّأ على الخادم — تم استخدام المساعد المحلي (ليس LLM).'
        : 'Real AI provider is not configured on the server — using Local Assistant (not an LLM).',
    }
  }
  return { text: local, mood: 'speaking', source: 'local', mode: 'local' }
}

export async function runProactiveCheck(
  signals: Signal[],
  snap: Snapshot,
  settings: NexusSettings,
  status: ServerStatus,
  state: EngineState,
  apiBase = '',
): Promise<ProactiveReply> {
  const mode = computeAIMode(settings, status)
  const li = resolveLang(settings.language, '', typeof navigator !== 'undefined' ? navigator.language : '')

  if (mode === 'real') {
    try {
      const res = await fetch(`${apiBase}/api/nexus/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'proactive',
          language: settings.language,
          detail: 'short',
          playfulness: settings.playfulness,
          messages: [],
          context: snap,
          signals,
        }),
      })
      if (res.ok) {
        const d = (await res.json()) as { speak?: boolean; text?: string; mood?: NexusMood }
        return { speak: Boolean(d.speak && d.text), text: d.text ?? '', mood: d.mood ?? 'curious', source: 'ai' }
      }
    } catch {
      // Do not silently fake AI on proactive failure
      return { speak: false, text: '', mood: 'idle', source: 'ai' }
    }
  }

  const res = localProactive(signals, snap, li, settings.playfulness, state.usedTopics)
  if (res.speak && res.topicKey) state.usedTopics.add(res.topicKey)
  return res
}
