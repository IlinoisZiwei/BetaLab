import assert from "node:assert/strict"
import test from "node:test"
import { gradeRank, gradeTier, hardestGrade } from "../../src/features/calendar/gradeTier.ts"

test("grades group into four tiers and unknown grades have none", () => {
  assert.equal(gradeTier("VIntro"), "t1")
  assert.equal(gradeTier("V0"), "t1")
  assert.equal(gradeTier("V1"), "t1")
  assert.equal(gradeTier("V2"), "t2")
  assert.equal(gradeTier("V3"), "t2")
  assert.equal(gradeTier("V4"), "t3")
  assert.equal(gradeTier("V5"), "t3")
  assert.equal(gradeTier("V6"), "t4")
  assert.equal(gradeTier("V10"), "t4")
  assert.equal(gradeTier("Unrated"), null)
  assert.equal(gradeTier(null), null)
})

test("the hardest grade of a day compares numbers, not text", () => {
  assert.equal(gradeRank("VIntro"), -1)
  assert.equal(hardestGrade(["V3", "V10", "V9"]), "V10")
  assert.equal(hardestGrade(["VIntro", "V0"]), "V0")
  assert.equal(hardestGrade([null, "Unrated"]), null)
  assert.equal(hardestGrade([]), null)
})
