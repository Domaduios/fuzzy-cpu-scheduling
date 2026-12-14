// NexusPetController: settings persistence and default configuration for the Shimeji-style NEXUS-7 pet.
import type { PetSettings } from './types.ts'

const PET_STORAGE_KEY = 'aethersched_nexus7_pet_v1'

export const DEFAULT_PET_SETTINGS: PetSettings = {
  autonomousMovement: true,
  movementSpeed: 1.0,
  animationIntensity: 1.0,
  roamFrequencySec: 11,
  enableDancing: true,
  enablePlayfulGestures: true,
  enableCursorInteraction: true,
  enableDragDrop: true,
  inactivityThresholdSec: 7,
  cooldownSec: 45,
  sameMessageCooldownSec: 120,
  aiDecisionCooldownSec: 20,
  attentionIntensity: 'balanced',
  focusCompanionMode: true,
  masterMute: false,
  attentionSoundEnabled: true,
  petSize: 'md',
  movementArea: 'full',
  alwaysVisible: true,
  sleeping: false,
  paused: false,
}

export function loadPetSettings(): PetSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PET_SETTINGS }
    const raw = localStorage.getItem(PET_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PET_SETTINGS }
    return { ...DEFAULT_PET_SETTINGS, ...(JSON.parse(raw) as Partial<PetSettings>) }
  } catch {
    return { ...DEFAULT_PET_SETTINGS }
  }
}

export function savePetSettings(s: PetSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PET_STORAGE_KEY, JSON.stringify(s))
    }
  } catch {
    // ignore storage errors
  }
}

export function resetPetSettings(): PetSettings {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(PET_STORAGE_KEY)
  } catch {
    // ignore
  }
  return { ...DEFAULT_PET_SETTINGS }
}
