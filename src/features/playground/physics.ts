import { LIMBS, holdById } from "./level.ts"
import { BLUE_7520 } from "./levels.ts"
import type { Level, Limb, Point } from "./level.ts"

// Original lightweight game implementation, inspired by Klifur's limb-drag
// interaction (https://torfi.itch.io/klifur). No Klifur assets/code are used.
// Distance projection follows the general position-based dynamics approach:
// https://matthias-research.github.io/pages/publications/posBasedDyn.pdf
// This is deliberately separate from Beta Translator's scientific solver.
type Joint = Limb | "leftShoulder" | "rightShoulder" | "leftHip" | "rightHip"
  | "leftElbow" | "rightElbow" | "leftKnee" | "rightKnee"
type Particle = Point & { px: number; py: number }
export type Scene = {
  level: Level
  joints: Record<Joint, Particle>
  grips: Record<Limb, number | null>
  moves: number
  won: boolean
  fallen: boolean
}
export type Drag = { limb: Limb; target: Point }
type Bone = readonly [Joint, Joint, number]
type Hinge = {
  root: Joint; joint: Joint; tip: Limb
  upper: number; lower: number; min: number; max: number; side: 1 | -1
}
// Interior angle in degrees: 180° is straight. These are stylized 2D game
// limits, not clinical ranges or a measured climber's joint mobility.
export const HINGES: readonly Hinge[] = [
  { root: "leftShoulder", joint: "leftElbow", tip: "leftHand", upper: 82, lower: 80, min: 30, max: 170, side: 1 },
  { root: "rightShoulder", joint: "rightElbow", tip: "rightHand", upper: 82, lower: 80, min: 30, max: 170, side: -1 },
  { root: "leftHip", joint: "leftKnee", tip: "leftFoot", upper: 100, lower: 100, min: 40, max: 170, side: 1 },
  { root: "rightHip", joint: "rightKnee", tip: "rightFoot", upper: 100, lower: 100, min: 40, max: 170, side: 1 },
]
export const MOTION = { gravity: 0.55, damping: 0.95, maxSpeed: 14 } as const
const TORSO: readonly Bone[] = [
  ["leftShoulder", "rightShoulder", 58], ["leftHip", "rightHip", 44],
  ["leftShoulder", "leftHip", 105], ["rightShoulder", "rightHip", 105],
  ["leftShoulder", "rightHip", Math.sqrt(13577)], ["rightShoulder", "leftHip", Math.sqrt(13577)],
]
export const BONES: readonly Bone[] = [...TORSO, ...HINGES.flatMap(({ root, joint, tip, upper, lower }): Bone[] =>
  [[root, joint, upper], [joint, tip, lower]])]
const isLimb = (joint: Joint): joint is Limb => LIMBS.includes(joint as Limb)
const pinned = (scene: Scene, joint: Joint) => isLimb(joint) && scene.grips[joint] !== null
const inverseMass = (scene: Scene, joint: Joint) => pinned(scene, joint) ? 0 : isLimb(joint) ? 1 : 0.5
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const reachAt = (hinge: Hinge, angle: number) => Math.sqrt(hinge.upper ** 2 + hinge.lower ** 2
  - 2 * hinge.upper * hinge.lower * Math.cos(angle * Math.PI / 180))
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const copyScene = (scene: Scene): Scene => ({
  ...scene, grips: { ...scene.grips },
  joints: Object.fromEntries(Object.entries(scene.joints).map(([id, p]) => [id, { ...p }])) as Scene["joints"],
})

export function gripPoint(limb: Limb, holdId: number, level = BLUE_7520): Point {
  const hold = holdById(level, holdId)!
  // Separate matched hands/feet so both remain easy to select.
  const offset = Math.min(14, hold.radius * 0.4)
  return { x: hold.x + (limb.startsWith("left") ? -offset : offset), y: hold.y - Math.min(6, hold.radius * 0.25) }
}

function pinGrips(scene: Scene) {
  for (const limb of LIMBS) {
    const id = scene.grips[limb]
    if (id !== null) Object.assign(scene.joints[limb], gripPoint(limb, id, scene.level))
  }
}

function projectDistance(scene: Scene, a: Joint, b: Joint, length: number) {
  const p = scene.joints[a], q = scene.joints[b]
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy)
  const wa = inverseMass(scene, a), wb = inverseMass(scene, b)
  if (!wa && !wb) return
  const nx = d > 1e-8 ? dx / d : 0, ny = d > 1e-8 ? dy / d : 1
  const amount = (d - length) / (wa + wb)
  p.x += nx * amount * wa; p.y += ny * amount * wa
  q.x -= nx * amount * wb; q.y -= ny * amount * wb
}

function projectHinge(scene: Scene, hinge: Hinge) {
  const root = scene.joints[hinge.root], tip = scene.joints[hinge.tip]
  // The cosine rule converts the permitted angle interval into a reach interval.
  // Adjust the endpoints first, then place the elbow/knee on one stable IK branch.
  // The side cannot flip through a straight limb or a completely folded joint.
  projectDistance(scene, hinge.root, hinge.tip,
    clamp(distance(root, tip), reachAt(hinge, hinge.min), reachAt(hinge, hinge.max)))
  const d = distance(root, tip)
  const nx = (tip.x - root.x) / d, ny = (tip.y - root.y) / d
  const along = (hinge.upper ** 2 - hinge.lower ** 2 + d * d) / (2 * d)
  const offset = Math.sqrt(Math.max(0, hinge.upper ** 2 - along ** 2)) * hinge.side
  scene.joints[hinge.joint].x = root.x + nx * along - ny * offset
  scene.joints[hinge.joint].y = root.y + ny * along + nx * offset
}

function project(scene: Scene, iterations: number) {
  for (let iteration = 0; iteration < iterations; iteration++) {
    for (const [a, b, length] of TORSO) projectDistance(scene, a, b, length)
    for (const hinge of HINGES) projectHinge(scene, hinge)
    pinGrips(scene)
  }
}

export function createScene(level = BLUE_7520): Scene {
  const hands = [gripPoint("leftHand", level.start.leftHand, level), gripPoint("rightHand", level.start.rightHand, level)]
  const dx = (hands[0].x + hands[1].x) / 2 - 637
  const dy = (hands[0].y + hands[1].y) / 2 - 610
  const positions: Record<Joint, Point> = {
    leftShoulder: { x: 588, y: 682 }, rightShoulder: { x: 646, y: 682 },
    leftHip: { x: 595, y: 787 }, rightHip: { x: 639, y: 787 },
    leftElbow: { x: 550, y: 615 }, rightElbow: { x: 712, y: 638 },
    leftKnee: { x: 530, y: 848 }, rightKnee: { x: 701, y: 841 },
    leftHand: { x: 0, y: 0 }, rightHand: { x: 0, y: 0 },
    leftFoot: { x: 0, y: 0 }, rightFoot: { x: 0, y: 0 },
  }
  for (const p of Object.values(positions)) { p.x += dx; p.y += dy }
  for (const limb of LIMBS) positions[limb] = gripPoint(limb, level.start[limb], level)
  const scene: Scene = {
    level,
    joints: Object.fromEntries(Object.entries(positions).map(([id, p]) => [id, { ...p, px: p.x, py: p.y }])) as Scene["joints"],
    grips: { ...level.start },
    moves: 0, won: false, fallen: false,
  }
  project(scene, 200)
  stopMotion(scene)
  return scene
}

function stopMotion(scene: Scene) {
  for (const p of Object.values(scene.joints)) { p.px = p.x; p.py = p.y }
}

/** One fixed 60 Hz step; callers cap catch-up time after a hidden tab. */
export function step(scene: Scene, drag?: Drag) {
  if (scene.won || scene.fallen) return
  for (const [id, p] of Object.entries(scene.joints) as [Joint, Particle][]) {
    const x = p.x, y = p.y
    if (!pinned(scene, id)) {
      p.x += clamp((p.x - p.px) * MOTION.damping, -MOTION.maxSpeed, MOTION.maxSpeed)
      p.y += clamp((p.y - p.py) * MOTION.damping, -MOTION.maxSpeed, MOTION.maxSpeed) + MOTION.gravity
    }
    p.px = x; p.py = y
  }
  // Gentle active posture: this climber tries to stay upright, unlike a limp ragdoll.
  if (LIMBS.some(limb => scene.grips[limb] !== null)) {
    for (const side of ["left", "right"] as const) {
      const shoulder = scene.joints[`${side}Shoulder`], hip = scene.joints[`${side}Hip`]
      shoulder.x += (hip.x - shoulder.x) * 0.01
      shoulder.y += (hip.y - 102 - shoulder.y) * 0.01
    }
  }
  if (drag && Number.isFinite(drag.target.x) && Number.isFinite(drag.target.y)) {
    const p = scene.joints[drag.limb]
    const d = distance(p, drag.target)
    const speed = Math.min(1, 22 / (d || 1))
    p.x += (drag.target.x - p.x) * speed
    p.y += (drag.target.y - p.y) * speed
  }
  project(scene, 48)
  if (!LIMBS.some(limb => scene.grips[limb] !== null) && scene.joints.leftHip.y > scene.level.viewBox[1] + scene.level.viewBox[3] + 24) {
    scene.fallen = true
  }
}

export function releaseGrip(scene: Scene, limb: Limb) {
  scene.grips[limb] = null
  scene.joints[limb].px = scene.joints[limb].x
  scene.joints[limb].py = scene.joints[limb].y
}

export const maxBoneError = (scene: Scene) => Math.max(...BONES.map(([a, b, length]) =>
  Math.abs(distance(scene.joints[a], scene.joints[b]) - length)))

export function hingeAngle(scene: Scene, hinge: Hinge): number {
  const a = scene.joints[hinge.root], b = scene.joints[hinge.joint], c = scene.joints[hinge.tip]
  const denominator = distance(a, b) * distance(b, c)
  if (denominator < 1e-8) return 0
  return Math.acos(clamp(((a.x - b.x) * (c.x - b.x) + (a.y - b.y) * (c.y - b.y)) / denominator, -1, 1)) * 180 / Math.PI
}

export function hingesValid(scene: Scene): boolean {
  return HINGES.every(hinge => {
    const root = scene.joints[hinge.root], joint = scene.joints[hinge.joint], tip = scene.joints[hinge.tip]
    const side = (tip.x - root.x) * (joint.y - root.y) - (tip.y - root.y) * (joint.x - root.x)
    const angle = hingeAngle(scene, hinge)
    return angle >= hinge.min - 0.1 && angle <= hinge.max + 0.1 && side * hinge.side > 0
  })
}

/** Only attach after a feasible projected pose; pointing at a distant hold is insufficient. */
export function attachGrip(scene: Scene, limb: Limb, holdId: number): boolean {
  const hold = holdById(scene.level, holdId)
  if (!hold || scene.won || scene.fallen || distance(scene.joints[limb], gripPoint(limb, holdId, scene.level)) > hold.radius + 26) return false
  const candidate = copyScene(scene)
  candidate.grips[limb] = holdId
  pinGrips(candidate)
  project(candidate, 320)
  if (maxBoneError(candidate) > 2 || !hingesValid(candidate)) return false
  candidate.moves += 1
  candidate.won = Boolean(hold.finish && limb.endsWith("Hand"))
  stopMotion(candidate)
  Object.assign(scene, candidate)
  return true
}

export function nearestHold(point: Point, level = BLUE_7520) {
  return [...level.holds].sort((a, b) => distance(a, point) - distance(b, point))
    .find(hold => distance(hold, point) <= hold.radius + 34)
}
