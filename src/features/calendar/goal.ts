export const DEFAULT_GOAL = 8
export const MIN_GOAL = 1
export const MAX_GOAL = 31

const key = (userId: string) => `betalab.wallGoal.${userId}`

// Stored in this browser only; the goal still works for the visit if storage is blocked.
export function readGoal(userId: string) {
  try {
    const saved = Number(localStorage.getItem(key(userId)))
    return Number.isInteger(saved) && saved >= MIN_GOAL && saved <= MAX_GOAL ? saved : DEFAULT_GOAL
  } catch { return DEFAULT_GOAL }
}

export function writeGoal(userId: string, goal: number) {
  try { localStorage.setItem(key(userId), String(goal)) } catch { /* ignore */ }
}
