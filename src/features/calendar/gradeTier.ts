// Grades have no colour of their own, so the calendar groups them into four tiers.
// Colour is only a hint: the grade text is always printed in the day circle too.
export type GradeTier = "t1" | "t2" | "t3" | "t4"

export const gradeTiers: { tier: GradeTier; label: string }[] = [
  { tier: "t1", label: "Intro–V1" },
  { tier: "t2", label: "V2–V3" },
  { tier: "t3", label: "V4–V5" },
  { tier: "t4", label: "V6+" },
]

export function gradeRank(grade: string | null | undefined): number | null {
  if (!grade) return null
  if (/^vintro$/i.test(grade)) return -1
  const match = /^v(\d+)$/i.exec(grade.trim())
  return match ? Number(match[1]) : null
}

export function gradeTier(grade: string | null | undefined): GradeTier | null {
  const rank = gradeRank(grade)
  if (rank === null) return null
  if (rank <= 1) return "t1"
  if (rank <= 3) return "t2"
  if (rank <= 5) return "t3"
  return "t4"
}

export function hardestGrade(grades: (string | null | undefined)[]): string | null {
  let best: string | null = null
  let bestRank = -Infinity
  for (const grade of grades) {
    const rank = gradeRank(grade)
    if (rank !== null && rank > bestRank) { best = grade ?? null; bestRank = rank }
  }
  return best
}
