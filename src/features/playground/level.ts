export type Point = { x: number; y: number }
export type Hold = Point & { id: number; radius: number; finish?: boolean }
export const LIMBS = ["leftHand", "rightHand", "leftFoot", "rightFoot"] as const
export type Limb = typeof LIMBS[number]
export type Level = {
  routeId: string
  image: string
  width: number
  height: number
  holds: readonly Hold[]
  start: Record<Limb, number>
  viewBox: readonly [number, number, number, number]
  color: string
}
export const LIMB_LABELS: Record<Limb, string> = {
  leftHand: "Left hand", rightHand: "Right hand",
  leftFoot: "Left foot", rightFoot: "Right foot",
}
export const holdById = (level: Level, id: number) => level.holds.find(hold => hold.id === id)
