// NexusGestureRegistry: authoritative catalog of NEXUS-7 movements, gestures, and emotions.
import type { PetGesture, PetSound } from './types.ts'

export interface GestureSpec {
  id: PetGesture
  label: string
  defaultDurationMs: number
  category: 'movement' | 'dance' | 'playful' | 'rest' | 'reaction'
  sound: PetSound
  isDance?: boolean
  isPlayful?: boolean
}

export const GESTURE_REGISTRY: Record<PetGesture, GestureSpec> = {
  idle:         { id: 'idle',         label: 'Idle',             defaultDurationMs: 2000, category: 'rest',     sound: 'none' },
  walk:         { id: 'walk',         label: 'Walking',          defaultDurationMs: 2800, category: 'movement', sound: 'walk' },
  run:          { id: 'run',          label: 'Running',          defaultDurationMs: 2200, category: 'movement', sound: 'run' },
  jump:         { id: 'jump',         label: 'Jump',             defaultDurationMs: 1100, category: 'movement', sound: 'jump' },
  double_jump:  { id: 'double_jump',  label: 'Double Jump',      defaultDurationMs: 1500, category: 'movement', sound: 'jump', isPlayful: true },
  hop:          { id: 'hop',          label: 'Playful Hop',      defaultDurationMs: 1200, category: 'movement', sound: 'jump', isPlayful: true },
  dash:         { id: 'dash',         label: 'Turbo Dash',       defaultDurationMs: 1200, category: 'movement', sound: 'run', isPlayful: true },
  bounce:       { id: 'bounce',       label: 'Happy Bounce',     defaultDurationMs: 1800, category: 'playful',  sound: 'jump', isPlayful: true },
  spin:         { id: 'spin',         label: '360° Spin',        defaultDurationMs: 1400, category: 'playful',  sound: 'attention', isPlayful: true },
  dance:        { id: 'dance',        label: 'Robot Dance',      defaultDurationMs: 3200, category: 'dance',    sound: 'dance', isDance: true, isPlayful: true },
  breakdance:   { id: 'breakdance',   label: 'Breakdance',       defaultDurationMs: 3400, category: 'dance',    sound: 'dance', isDance: true, isPlayful: true },
  wiggle:       { id: 'wiggle',       label: 'Wiggle',           defaultDurationMs: 1600, category: 'playful',  sound: 'click', isPlayful: true },
  happy_bounce: { id: 'happy_bounce', label: 'Happy Bounce',     defaultDurationMs: 1800, category: 'reaction', sound: 'success', isPlayful: true },
  head_shake:   { id: 'head_shake',   label: 'Head Shake',       defaultDurationMs: 1400, category: 'reaction', sound: 'error' },
  nod:          { id: 'nod',          label: 'Nod',              defaultDurationMs: 1200, category: 'reaction', sound: 'click' },
  wave:         { id: 'wave',         label: 'Wave',             defaultDurationMs: 2200, category: 'reaction', sound: 'greeting' },
  salute:       { id: 'salute',       label: 'Salute',           defaultDurationMs: 1800, category: 'reaction', sound: 'greeting' },
  facepalm:     { id: 'facepalm',     label: 'Facepalm',         defaultDurationMs: 2200, category: 'playful',  sound: 'error', isPlayful: true },
  shrug:        { id: 'shrug',        label: 'Shrug',            defaultDurationMs: 1800, category: 'playful',  sound: 'click', isPlayful: true },
  stretch:      { id: 'stretch',      label: 'Stretch',          defaultDurationMs: 2400, category: 'rest',     sound: 'wake' },
  yawn:         { id: 'yawn',         label: 'Yawn',             defaultDurationMs: 2200, category: 'rest',     sound: 'sleep' },
  sleep:        { id: 'sleep',        label: 'Sleeping',         defaultDurationMs: 5000, category: 'rest',     sound: 'sleep' },
  wake_up:      { id: 'wake_up',      label: 'Wake Up',          defaultDurationMs: 1600, category: 'rest',     sound: 'wake' },
  trip:         { id: 'trip',         label: 'Trip & Recover',   defaultDurationMs: 2200, category: 'playful',  sound: 'error', isPlayful: true },
  fall_recover: { id: 'fall_recover', label: 'Landing Recovery', defaultDurationMs: 1200, category: 'reaction', sound: 'landing' },
  celebrate:    { id: 'celebrate',    label: 'Celebrate',        defaultDurationMs: 2800, category: 'reaction', sound: 'success' },
  applaud:      { id: 'applaud',      label: 'Applaud',          defaultDurationMs: 2400, category: 'reaction', sound: 'success' },
  peek:         { id: 'peek',         label: 'Edge Peek',        defaultDurationMs: 2800, category: 'playful',  sound: 'attention', isPlayful: true },
  peekaboo:     { id: 'peekaboo',     label: 'Peekaboo',         defaultDurationMs: 2600, category: 'playful',  sound: 'attention', isPlayful: true },
  hide_reappear:{ id: 'hide_reappear',label: 'Hide & Reappear',  defaultDurationMs: 2800, category: 'playful',  sound: 'attention', isPlayful: true },
  play_dead:    { id: 'play_dead',    label: 'Play Dead',        defaultDurationMs: 2600, category: 'playful',  sound: 'error', isPlayful: true },
  surprise:     { id: 'surprise',     label: 'Surprise!',        defaultDurationMs: 1800, category: 'reaction', sound: 'attention', isPlayful: true },
  sit:          { id: 'sit',          label: 'Sitting',          defaultDurationMs: 3600, category: 'rest',     sound: 'none' },
  point:        { id: 'point',        label: 'Pointing',         defaultDurationMs: 2400, category: 'reaction', sound: 'attention' },
}

export function getGestureSpec(g: PetGesture): GestureSpec {
  return GESTURE_REGISTRY[g] ?? GESTURE_REGISTRY.idle
}

export function pickRandomGesture(allowDance: boolean, allowPlayful: boolean): PetGesture {
  const pool: PetGesture[] = ['walk', 'run', 'jump', 'wave', 'sit', 'stretch']
  if (allowDance) pool.push('dance', 'breakdance')
  if (allowPlayful) pool.push('spin', 'double_jump', 'hop', 'bounce', 'wiggle', 'peekaboo', 'trip', 'surprise', 'salute')
  return pool[Math.floor(Math.random() * pool.length)]
}
