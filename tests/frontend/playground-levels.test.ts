import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"
import movement from "../../src/data/movementRoutes.json" with { type: "json" }
import gymB from "../../src/data/gymBRoutes.json" with { type: "json" }
import { LIMBS } from "../../src/features/playground/level.ts"
import type { Limb } from "../../src/features/playground/level.ts"
import { BLUE_7520, PLAYGROUND_LEVELS, playgroundLevel } from "../../src/features/playground/levels.ts"
import { attachGrip, copyScene, createScene, distance, gripPoint, hingesValid, maxBoneError, releaseGrip, step } from "../../src/features/playground/physics.ts"

test("both gyms' first ten default cards have levels, with the original blue level retained", () => {
  const firstTen = (ids: string[]) => ids.sort().slice(0, 10)
  const expected = [...firstTen([...movement.map(r => r.id), "demo-trial1", "demo-trial3"]),
    ...firstTen(gymB.map(r => r.id)), BLUE_7520.routeId].sort()
  assert.deepEqual(PLAYGROUND_LEVELS.map(level => level.routeId).sort(), expected)
  assert.equal(new Set(expected).size, 21)
  assert.equal(playgroundLevel("movement-7519-teal"), undefined)
  assert.equal(playgroundLevel("gymb-7760-red"), undefined)
})

test("each level uses its own existing photo, valid contact coordinates and a visible finish", () => {
  for (const level of PLAYGROUND_LEVELS) {
    const photo = [...movement, ...gymB].find(r => r.id === level.routeId)
    if (photo) {
      assert.equal(level.image, photo.image)
      assert.ok(existsSync(new URL(`../../public/${level.image}`, import.meta.url)))
    } else assert.equal(level.image, `/api/demo-previews/route/${level.routeId}/wall`)
    assert.ok(level.holds.length >= 4)
    assert.equal(level.holds.filter(hold => hold.finish).length, 1)
    for (const hold of level.holds) {
      assert.ok(hold.x >= 0 && hold.x <= level.width && hold.y >= 0 && hold.y <= level.height)
      assert.ok(hold.radius > 0)
      const [x, y, width, height] = level.viewBox
      assert.ok(hold.x >= x && hold.x <= x+width && hold.y >= y && hold.y <= y+height)
    }
    for (const limb of LIMBS) assert.ok(level.holds.some(hold => hold.id === level.start[limb] && !hold.finish))
  }
})

for (const level of PLAYGROUND_LEVELS) {
  test(`${level.routeId}: stable start, reachable finish, joint limits and isolated reset`, () => {
    let scene = createScene(level)
    const initial = copyScene(scene), other = createScene(BLUE_7520)
    assert.ok(maxBoneError(scene) < 2, "start must be feasible")
    for (let i = 0; i < 90; i++) step(scene)
    assert.ok(maxBoneError(scene) < 2 && hingesValid(scene), "settled start must remain feasible")
    for (const limb of LIMBS) assert.equal(distance(scene.joints[limb], gripPoint(limb, scene.grips[limb]!, level)), 0)
    function move(limb: Limb, id: number) {
      if (scene.grips[limb] === id) return true
      const candidate = copyScene(scene)
      releaseGrip(candidate, limb)
      for (let frame = 0; frame < 65; frame++) {
        step(candidate, { limb, target: gripPoint(limb, id, level) })
        assert.ok(hingesValid(candidate), "no angle/branch violation while reaching")
      }
      if (!attachGrip(candidate, limb, id)) return false
      assert.ok(maxBoneError(candidate) < 2)
      scene = candidate
      return true
    }
    for (let id = Math.max(level.start.leftHand, level.start.rightHand)+1; id <= level.holds.length && !scene.won; id++) {
      assert.ok(move("rightFoot", id-2), `right foot → ${id-2}`)
      assert.ok(move("leftFoot", id-2), `left foot → ${id-2}`)
      if (!move("leftHand", id)) {
        move("rightFoot", id-1); move("leftFoot", id-1)
        assert.ok(move("leftHand", id), `left hand → ${id}`)
      }
      if (!scene.won) assert.ok(move("rightHand", id), `right hand → ${id}`)
    }
    assert.equal(scene.won, true)
    assert.deepEqual(createScene(level), initial, "reset returns to this wall's start")
    assert.deepEqual(other, createScene(BLUE_7520), "another wall's state is independent")
  })
}
