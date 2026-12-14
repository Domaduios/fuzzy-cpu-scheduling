// NexusMemory: settings (persistent preferences) + optional conversation memory. Only what is needed; no secrets.
import type { ChatMsg, NexusSettings } from './types.ts'

export const DEFAULT_SETTINGS: NexusSettings = {
  enabled: true,
  aiEnabled: false,       // privacy: nothing leaves the browser until the user opts in
  proactiveEnabled: true,
  playfulness: 65,
  soundEnabled: true,
  voiceEnabled: false,
  volume: 0.45,
  language: 'auto',
  detail: 'short',
  memoryEnabled: true,
}

const K_SETTINGS = 'aethersched_nexus7_settings_v2'
const K_CHAT = 'aethersched_nexus7_chat_v1'
const MAX_STORED = 40

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

function defaultStorage(): KV | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

export function loadSettings(store: KV | null = defaultStorage()): NexusSettings {
  try {
    const raw = store?.getItem(K_SETTINGS)
    if (raw) {
      const p = JSON.parse(raw) as Partial<NexusSettings>
      return { ...DEFAULT_SETTINGS, ...p, volume: clamp(Number(p.volume ?? DEFAULT_SETTINGS.volume), 0, 1), playfulness: clamp(Number(p.playfulness ?? DEFAULT_SETTINGS.playfulness), 0, 100) }
    }
  } catch { /* ignore corrupt storage */ }
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(s: NexusSettings, store: KV | null = defaultStorage()): void {
  try { store?.setItem(K_SETTINGS, JSON.stringify(s)) } catch { /* ignore */ }
}

export function loadConversation(s: NexusSettings, store: KV | null = defaultStorage()): ChatMsg[] {
  if (!s.memoryEnabled) return []
  try {
    const raw = store?.getItem(K_CHAT)
    const arr = raw ? (JSON.parse(raw) as ChatMsg[]) : []
    return Array.isArray(arr) ? arr.slice(-MAX_STORED) : []
  } catch {
    return []
  }
}

export function saveConversation(msgs: ChatMsg[], s: NexusSettings, store: KV | null = defaultStorage()): void {
  try {
    if (!s.memoryEnabled) { store?.removeItem(K_CHAT); return }
    store?.setItem(K_CHAT, JSON.stringify(msgs.slice(-MAX_STORED)))
  } catch { /* ignore */ }
}

export function clearConversation(store: KV | null = defaultStorage()): void {
  try { store?.removeItem(K_CHAT) } catch { /* ignore */ }
}

/** Resets preferences and conversation memory. */
export function resetAssistantMemory(store: KV | null = defaultStorage()): NexusSettings {
  try { store?.removeItem(K_SETTINGS); store?.removeItem(K_CHAT) } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS }
}

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo
}
