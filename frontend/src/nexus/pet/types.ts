// NEXUS-7 Shimeji-style autonomous pet types.

export type PetMovement =
  | 'roam'
  | 'approach_cursor'
  | 'dodge_cursor'
  | 'random_walk'
  | 'center'
  | 'edge_peek'
  | 'circle'
  | 'zigzag'
  | 'stay'

export type PetGesture =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'double_jump'
  | 'hop'
  | 'dash'
  | 'bounce'
  | 'spin'
  | 'dance'
  | 'breakdance'
  | 'wiggle'
  | 'happy_bounce'
  | 'head_shake'
  | 'nod'
  | 'wave'
  | 'salute'
  | 'facepalm'
  | 'shrug'
  | 'stretch'
  | 'yawn'
  | 'sleep'
  | 'wake_up'
  | 'trip'
  | 'fall_recover'
  | 'celebrate'
  | 'applaud'
  | 'peek'
  | 'peekaboo'
  | 'hide_reappear'
  | 'play_dead'
  | 'surprise'
  | 'sit'
  | 'point'

export type PetEmotion =
  | 'curious'
  | 'excited'
  | 'sleepy'
  | 'playful'
  | 'annoyed'
  | 'confused'
  | 'proud'
  | 'mischievous'
  | 'focused'
  | 'encouraging'
  | 'happy'

export type PetSound =
  | 'walk'
  | 'jump'
  | 'landing'
  | 'run'
  | 'dance'
  | 'attention'
  | 'greeting'
  | 'success'
  | 'error'
  | 'click'
  | 'sleep'
  | 'wake'
  | 'none'

export type PetSize = 'sm' | 'md' | 'lg'
export type MovementArea = 'full' | 'bottom' | 'sides'
export type AttentionIntensity = 'gentle' | 'balanced' | 'playful'

export interface PetSettings {
  autonomousMovement: boolean
  movementSpeed: number        // 0.5 .. 1.8
  animationIntensity: number   // 0.5 .. 1.5
  roamFrequencySec: number     // 6 .. 30
  enableDancing: boolean
  enablePlayfulGestures: boolean
  enableCursorInteraction: boolean
  enableDragDrop: boolean
  inactivityThresholdSec: number // default 7
  cooldownSec: number            // attention cooldown, default 45
  sameMessageCooldownSec: number // default 120
  aiDecisionCooldownSec: number  // default 20
  attentionIntensity: AttentionIntensity
  focusCompanionMode: boolean
  masterMute: boolean
  attentionSoundEnabled: boolean
  petSize: PetSize
  movementArea: MovementArea
  alwaysVisible: boolean
  sleeping: boolean
  paused: boolean
}

export interface PetDecision {
  eventId?: string
  decision: 'act' | 'stay_silent'
  gesture: PetGesture
  movement: PetMovement
  emotion: PetEmotion
  message: string
  speak: boolean
  sound: PetSound
  durationMs: number
  reason: string
  source: 'ai' | 'local'
}

export interface PetPose {
  x: number
  y: number
  vx: number
  vy: number
  facing: 1 | -1
  gesture: PetGesture
  emotion: PetEmotion
  dragging: boolean
  grounded: boolean
  squash: number // 1 = normal, <1 squashed, >1 stretched
  peekingEdge: 'left' | 'right' | null
}
