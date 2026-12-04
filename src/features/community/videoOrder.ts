export type VideoOrder = "latest" | "profile" | "likes"

type Measurements = { height_cm?: number | null; arm_span_cm?: number | null }

export function profileDistance(viewer: Measurements, climber: Measurements) {
  if (viewer.height_cm == null || viewer.arm_span_cm == null ||
      climber.height_cm == null || climber.arm_span_cm == null) {
    return Number.MAX_VALUE
  }
  return Math.abs(viewer.height_cm - climber.height_cm) +
    Math.abs(viewer.arm_span_cm - climber.arm_span_cm)
}

export function newestFirst(a: { created_at: string }, b: { created_at: string }) {
  return Date.parse(b.created_at) - Date.parse(a.created_at)
}
