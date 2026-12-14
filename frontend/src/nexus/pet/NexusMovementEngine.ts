// NexusMovementEngine: Shimeji-style full-viewport physics, roaming, jumping, dodging, and drag/drop engine.
import type { MovementArea, PetEmotion, PetGesture, PetMovement, PetPose, PetSize } from './types.ts'

export interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  width: number
  height: number
}

export const PET_DIMENSIONS: Record<PetSize, { w: number; h: number }> = {
  sm: { w: 72, h: 88 },
  md: { w: 94, h: 114 },
  lg: { w: 118, h: 142 },
}

export function computeSafeBounds(
  vw: number,
  vh: number,
  size: PetSize,
  area: MovementArea,
  navbarHeight = 76,
): Bounds {
  const { w, h } = PET_DIMENSIONS[size]
  const pad = vw < 560 ? 8 : 16
  const minX = pad
  const maxX = Math.max(minX, vw - w - pad)
  const topFloor = Math.max(navbarHeight + 10, pad)
  const bottomY = Math.max(topFloor, vh - h - pad)

  let minY = topFloor
  if (area === 'bottom') {
    minY = Math.max(topFloor, bottomY - Math.round(vh * 0.22))
  }
  return { minX, maxX, minY, maxY: bottomY, width: vw, height: vh }
}

export interface MovementTarget {
  kind: PetMovement
  tx: number
  ty: number
  until: number
  speedScale: number
  phase: number
}

export class NexusMovementEngine {
  pose: PetPose
  bounds: Bounds
  target: MovementTarget | null = null
  private gestureUntil = 0
  private doubleJumpPending = false
  private onLandCb?: () => void

  constructor(vw = 1280, vh = 760, size: PetSize = 'md', area: MovementArea = 'full', onLand?: () => void) {
    this.bounds = computeSafeBounds(vw, vh, size, area)
    this.onLandCb = onLand
    this.pose = {
      x: Math.round(this.bounds.maxX * 0.72),
      y: this.bounds.maxY,
      vx: 0,
      vy: 0,
      facing: -1,
      gesture: 'wave',
      emotion: 'happy',
      dragging: false,
      grounded: true,
      squash: 1,
      peekingEdge: null,
    }
  }

  resize(vw: number, vh: number, size: PetSize, area: MovementArea): void {
    this.bounds = computeSafeBounds(vw, vh, size, area)
    this.clampToBounds()
  }

  clampToBounds(): void {
    const b = this.bounds
    if (this.pose.x < b.minX) this.pose.x = b.minX
    if (this.pose.x > b.maxX) this.pose.x = b.maxX
    if (this.pose.y < b.minY) this.pose.y = b.minY
    if (this.pose.y > b.maxY) {
      this.pose.y = b.maxY
      this.pose.grounded = true
      this.pose.vy = 0
    }
  }

  startDrag(): void {
    this.pose.dragging = true
    this.pose.grounded = false
    this.pose.vx = 0
    this.pose.vy = 0
    this.pose.peekingEdge = null
    this.target = null
    this.pose.gesture = 'surprise'
    this.pose.emotion = 'curious'
  }

  moveDrag(x: number, y: number): void {
    if (!this.pose.dragging) return
    const dx = x - this.pose.x
    if (Math.abs(dx) > 1.5) this.pose.facing = dx >= 0 ? 1 : -1
    this.pose.vx = dx * 12
    this.pose.x = x
    this.pose.y = y
    this.clampToBounds()
  }

  endDrag(): void {
    if (!this.pose.dragging) return
    this.pose.dragging = false
    this.pose.vx = Math.max(-280, Math.min(280, this.pose.vx))
    this.pose.vy = -80
    this.pose.gesture = 'fall_recover'
    this.gestureUntil = performance.now() + 900
  }

  triggerJump(doubleJump = false): void {
    if (this.pose.dragging) return
    this.pose.grounded = false
    this.pose.vy = -520
    this.pose.squash = 1.18
    this.pose.gesture = doubleJump ? 'double_jump' : 'jump'
    this.doubleJumpPending = doubleJump
    this.gestureUntil = performance.now() + (doubleJump ? 1400 : 1000)
  }

  setAction(
    gesture: PetGesture,
    movement: PetMovement,
    emotion: PetEmotion,
    durationMs: number,
    cursor: { x: number; y: number } | null,
    speedMul = 1,
    area: MovementArea = 'full',
  ): void {
    if (this.pose.dragging) return
    const now = performance.now()
    this.pose.gesture = gesture
    this.pose.emotion = emotion
    this.pose.peekingEdge = null
    this.gestureUntil = now + durationMs

    if (gesture === 'jump' || gesture === 'double_jump' || gesture === 'hop' || gesture === 'bounce') {
      this.triggerJump(gesture === 'double_jump')
    }

    const b = this.bounds
    const pickY = () => (area === 'bottom' ? b.maxY : b.minY + Math.random() * Math.max(1, b.maxY - b.minY))

    if (movement === 'stay') {
      this.target = null
      this.pose.vx = 0
      return
    }

    if (movement === 'center') {
      this.target = {
        kind: 'center',
        tx: (b.minX + b.maxX) / 2,
        ty: Math.min(b.maxY, Math.max(b.minY, (b.minY + b.maxY) * 0.62)),
        until: now + durationMs,
        speedScale: 1.15 * speedMul,
        phase: 0,
      }
      return
    }

    if (movement === 'edge_peek') {
      const leftSide = Math.random() < 0.5
      this.pose.peekingEdge = leftSide ? 'left' : 'right'
      this.pose.facing = leftSide ? 1 : -1
      this.target = {
        kind: 'edge_peek',
        tx: leftSide ? b.minX : b.maxX,
        ty: b.minY + (b.maxY - b.minY) * (0.35 + Math.random() * 0.4),
        until: now + durationMs,
        speedScale: 1.3 * speedMul,
        phase: 0,
      }
      return
    }

    if (movement === 'approach_cursor' && cursor) {
      const tx = Math.max(b.minX, Math.min(b.maxX, cursor.x - 45))
      const ty = area === 'bottom' ? b.maxY : Math.max(b.minY, Math.min(b.maxY, cursor.y - 30))
      this.target = { kind: 'approach_cursor', tx, ty, until: now + durationMs, speedScale: 1.15 * speedMul, phase: 0 }
      return
    }

    if (movement === 'dodge_cursor' && cursor) {
      const awayX = this.pose.x < cursor.x ? b.minX + 24 : b.maxX - 24
      const awayY = area === 'bottom' ? b.maxY : (this.pose.y < cursor.y ? b.minY + 30 : b.maxY)
      this.target = { kind: 'dodge_cursor', tx: awayX, ty: awayY, until: now + 1300, speedScale: 1.85 * speedMul, phase: 0 }
      this.triggerJump(false)
      this.pose.gesture = 'run'
      this.pose.emotion = 'mischievous'
      return
    }

    // roam / random_walk / circle / zigzag
    const tx = area === 'sides'
      ? (Math.random() < 0.5 ? b.minX + 20 : b.maxX - 20)
      : b.minX + Math.random() * Math.max(1, b.maxX - b.minX)
    const ty = pickY()
    const isRun = gesture === 'run' || gesture === 'dash'
    this.target = {
      kind: movement,
      tx,
      ty,
      until: now + durationMs,
      speedScale: (isRun ? 1.75 : 1.0) * speedMul,
      phase: Math.random() * Math.PI * 2,
    }
  }

  /** Moves away if an active input/form overlaps the robot's current spot. */
  evadeRect(rect: { left: number; top: number; right: number; bottom: number }, size: PetSize): boolean {
    if (this.pose.dragging) return false
    const { w, h } = PET_DIMENSIONS[size]
    const overlap =
      this.pose.x < rect.right + 16 &&
      this.pose.x + w > rect.left - 16 &&
      this.pose.y < rect.bottom + 16 &&
      this.pose.y + h > rect.top - 16
    if (!overlap) return false
    const b = this.bounds
    const tx = rect.left > b.width / 2 ? b.minX + 14 : b.maxX - 14
    this.target = { kind: 'roam', tx, ty: b.maxY, until: performance.now() + 1400, speedScale: 1.6, phase: 0 }
    this.pose.gesture = 'walk'
    this.pose.emotion = 'focused'
    return true
  }

  step(dtSec: number, nowMs: number, reducedMotion = false): void {
    const dt = Math.min(0.05, Math.max(0.001, dtSec))
    this.pose.squash += (1 - this.pose.squash) * Math.min(1, dt * 10)

    if (this.pose.dragging) return

    // Gravity / vertical air physics when jumping or dropped
    if (!this.pose.grounded || this.pose.vy !== 0) {
      this.pose.vy += 1280 * dt
      this.pose.y += this.pose.vy * dt
      this.pose.x += this.pose.vx * dt
      if (this.doubleJumpPending && this.pose.vy > 20) {
        this.doubleJumpPending = false
        this.pose.vy = -460
        this.pose.squash = 1.15
      }
      if (this.pose.y >= this.bounds.maxY) {
        this.pose.y = this.bounds.maxY
        this.pose.vy = 0
        this.pose.vx *= 0.35
        this.pose.grounded = true
        this.pose.squash = 0.78
        this.onLandCb?.()
      }
      this.clampToBounds()
    }

    // Target steering
    if (this.target && nowMs < this.target.until && !reducedMotion) {
      const dx = this.target.tx - this.pose.x
      const dy = this.target.ty - this.pose.y
      const dist = Math.hypot(dx, dy)
      if (dist > 8) {
        const speed = 155 * this.target.speedScale
        this.pose.vx = (dx / dist) * speed
        if (this.pose.grounded) {
          this.pose.vy = 0
          this.pose.y += (dy / dist) * speed * 0.75 * dt
        }
        if (this.target.kind === 'zigzag') {
          this.target.phase += dt * 7
          this.pose.y += Math.sin(this.target.phase) * 90 * dt
        } else if (this.target.kind === 'circle') {
          this.target.phase += dt * 4
          this.pose.x += Math.cos(this.target.phase) * 90 * dt
          this.pose.y += Math.sin(this.target.phase) * 70 * dt
        }
        this.pose.x += this.pose.vx * dt
        if (Math.abs(this.pose.vx) > 4) this.pose.facing = this.pose.vx >= 0 ? 1 : -1
        this.clampToBounds()
      } else {
        this.pose.vx = 0
        this.target = null
        if (this.pose.gesture === 'walk' || this.pose.gesture === 'run') {
          this.pose.gesture = 'idle'
        }
      }
    } else if (this.target && nowMs >= this.target.until) {
      this.target = null
      this.pose.vx = 0
    }

    if (nowMs >= this.gestureUntil && this.pose.gesture !== 'sleep' && this.pose.gesture !== 'sit' && !this.target) {
      this.pose.gesture = 'idle'
      this.pose.peekingEdge = null
    }
  }
}
