import assert from "node:assert/strict"
import test from "node:test"
import { LIMBS } from "../../src/features/playground/level.ts"
import { HINGES, MOTION, attachGrip, copyScene, createScene, distance, gripPoint, hingeAngle, hingesValid, maxBoneError, releaseGrip, step } from "../../src/features/playground/physics.ts"
import type { Limb } from "../../src/features/playground/level.ts"

test("anchored hands/feet stay on the photo holds while the body settles", () => {
  const scene = createScene()
  for (let i = 0; i < 600; i++) step(scene)
  for (const limb of LIMBS) assert.equal(distance(scene.joints[limb], gripPoint(limb, scene.grips[limb]!)), 0)
  assert.ok(maxBoneError(scene) < 2)
})

test("pointing at a distant finish cannot teleport or stretch a hand to it", () => {
  const scene = createScene()
  releaseGrip(scene, "leftHand")
  for (let i = 0; i < 180; i++) step(scene, { limb: "leftHand", target: gripPoint("leftHand", 9) })
  assert.equal(attachGrip(scene, "leftHand", 9), false)
  assert.equal(scene.won, false)
  assert.ok(maxBoneError(scene) < 3)
  for (const p of Object.values(scene.joints)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y))
})

test("a reachable sequence completes Blue 7520 using only actual blue holds", () => {
  const scene = createScene()
  const path: [Limb, number][] = [
    // Bring the foot up before the next reach; joint limits rule out stretching.
    ["leftHand", 4], ["rightFoot", 3], ["rightHand", 5], ["leftFoot", 3],
    ["rightHand", 6], ["leftHand", 7], ["rightFoot", 5], ["leftFoot", 6],
    ["rightHand", 7], ["leftHand", 8], ["rightFoot", 7], ["leftFoot", 7],
    ["rightHand", 8], ["leftHand", 9],
  ]
  for (const [limb, hold] of path) {
    releaseGrip(scene, limb)
    for (let i = 0; i < 65; i++) {
      step(scene, { limb, target: gripPoint(limb, hold) })
      assert.ok(hingesValid(scene), `${limb}: limits hold throughout the move`)
    }
    assert.equal(attachGrip(scene, limb, hold), true, `${limb} → ${hold}`)
    assert.ok(maxBoneError(scene) < 2)
  }
  assert.equal(scene.moves, path.length)
  assert.equal(scene.won, true)
  const finished = copyScene(scene)
  step(scene)
  assert.deepEqual(scene, finished)
})

test("undo snapshots are independent and releasing all grips produces a recoverable fall", () => {
  const scene = createScene(), snapshot = copyScene(scene)
  for (const limb of LIMBS) releaseGrip(scene, limb)
  for (let i = 0; i < 600; i++) step(scene)
  assert.equal(scene.fallen, true)
  assert.equal(snapshot.fallen, false)
  assert.deepEqual(snapshot.grips, { leftHand: 3, rightHand: 3, leftFoot: 2, rightFoot: 1 })
  assert.deepEqual(createScene(), snapshot)
})

test("bad targets and missing holds never create invalid poses or a finish", () => {
  const scene = createScene()
  releaseGrip(scene, "rightHand")
  step(scene, { limb: "rightHand", target: { x: NaN, y: Infinity } })
  assert.equal(attachGrip(scene, "rightHand", 100), false)
  assert.equal(scene.won, false)
  assert.ok(maxBoneError(scene) < 2)
})

test("a foot touching the final hold is not a hand finish", () => {
  const scene = createScene(), target = gripPoint("leftFoot", 9)
  const dx = target.x - scene.joints.leftFoot.x, dy = target.y - scene.joints.leftFoot.y
  for (const limb of LIMBS) releaseGrip(scene, limb)
  for (const p of Object.values(scene.joints)) {
    p.x += dx; p.y += dy; p.px = p.x; p.py = p.y
  }
  assert.equal(attachGrip(scene, "leftFoot", 9), true)
  assert.equal(scene.won, false)
})

test("collapsed, overstretched and reversed joints recover to their angle and bend limits", () => {
  for (const hinge of HINGES) {
    for (const mode of ["collapsed", "stretched", "reversed"]) {
      const scene = createScene()
      releaseGrip(scene, hinge.tip)
      const root = scene.joints[hinge.root], tip = scene.joints[hinge.tip], joint = scene.joints[hinge.joint]
      if (mode === "collapsed") { tip.x = root.x; tip.y = root.y }
      if (mode === "stretched") { tip.x = root.x + 1000; tip.y = root.y }
      if (mode === "reversed") {
        const dx = tip.x - root.x, dy = tip.y - root.y
        const dot = ((joint.x - root.x) * dx + (joint.y - root.y) * dy) / (dx * dx + dy * dy)
        joint.x = 2 * (root.x + dot * dx) - joint.x
        joint.y = 2 * (root.y + dot * dy) - joint.y
      }
      for (const p of Object.values(scene.joints)) { p.px = p.x; p.py = p.y }
      step(scene)
      assert.ok(hingesValid(scene), `${hinge.joint}: ${mode}`)
      const angle = hingeAngle(scene, hinge)
      assert.ok(angle >= hinge.min - 0.01 && angle <= hinge.max + 0.01)
    }
  }
})

test("a released foot drops under gravity while the remaining holds stay pinned", () => {
  const scene = createScene()
  for (let i = 0; i < 90; i++) step(scene)
  const before = scene.joints.leftFoot.y
  releaseGrip(scene, "leftFoot")
  for (let i = 0; i < 90; i++) {
    step(scene)
    assert.ok(hingesValid(scene))
  }
  assert.ok(scene.joints.leftFoot.y > before + 100)
  for (const limb of ["leftHand", "rightHand", "rightFoot"] as const) {
    assert.equal(distance(scene.joints[limb], gripPoint(limb, scene.grips[limb]!)), 0)
  }
  assert.ok(maxBoneError(scene) < 2)
})

test("an unsupported body accelerates downward without an artificial upright force", () => {
  const scene = createScene()
  for (const limb of LIMBS) releaseGrip(scene, limb)
  const y0 = scene.joints.leftHip.y
  step(scene)
  const y1 = scene.joints.leftHip.y
  step(scene)
  const y2 = scene.joints.leftHip.y
  assert.ok(Math.abs(y1 - y0 - MOTION.gravity) < 0.01)
  assert.ok(y2 - y1 > y1 - y0)
  assert.ok(hingesValid(scene))
})

test("large pulls in every direction keep joint angles and bend sides bounded", () => {
  for (const limb of LIMBS) {
    const scene = createScene()
    releaseGrip(scene, limb)
    for (let i = 0; i < 360; i++) {
      const angle = i * Math.PI / 90
      step(scene, { limb, target: { x: 500 + 1500 * Math.cos(angle), y: 500 + 1500 * Math.sin(angle) } })
      assert.ok(hingesValid(scene), `${limb}: step ${i}`)
      for (const p of Object.values(scene.joints)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y))
    }
  }
})
