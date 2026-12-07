import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { LIMBS, LIMB_LABELS } from "./level"
import type { Level, Limb, Point } from "./level"
import { attachGrip, copyScene, createScene, distance, gripPoint, nearestHold, releaseGrip, step } from "./physics"
import type { Scene } from "./physics"
import "./playground.css"

type Move = { limb: Limb; target: Point; before: Scene; pointer?: number; hold?: number; frames?: number }
const INTRO = "Drag a hand or foot onto a marked hold. Reach the flag!"

export default function ClimbPlayground({ level, gym, name, grade, onClose }: {
  level: Level; gym: string; name: string; grade: string; onClose: () => void
}) {
  const phone = document.querySelector<HTMLElement>(".prototype-shell > .phone")
  const [view, setView] = useState(() => createScene(level))
  const scene = useRef(view)
  const move = useRef<Move | null>(null)
  const gesture = useRef<{ pointer: number; start: Point; limb?: Limb } | null>(null)
  const history = useRef<Scene[]>([])
  const svg = useRef<SVGSVGElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const [selected, setSelected] = useState<Limb>("leftHand")
  const [status, setStatus] = useState(INTRO)
  const [busy, setBusy] = useState(false)
  const [imageFailed, setImageFailed] = useState(false)
  const [target, setTarget] = useState<Point | null>(null)
  const wallUrl = level.image.startsWith("/api/") ? level.image : `${import.meta.env.BASE_URL}${level.image}`

  useEffect(() => {
    // Check with HTMLImageElement: SVG image errors are not reliably reported.
    const image = new Image()
    image.onerror = () => setImageFailed(true)
    image.src = wallUrl
    return () => { image.onerror = null }
  }, [wallUrl])

  function finishMove(hold?: number) {
    const active = move.current
    if (!active) return
    if (hold !== undefined) {
      if (attachGrip(scene.current, active.limb, hold)) {
        if (active.before.grips[active.limb] !== hold) history.current.push(active.before)
        else scene.current.moves = active.before.moves
        setStatus(scene.current.won ? "Finish reached. Nicely climbed!" : `${LIMB_LABELS[active.limb]} secured. Your next move?`)
      } else {
        scene.current = active.before
        setStatus("Too far or too tightly bent. Move another hand or foot first.")
      }
    } else {
      history.current.push(active.before)
      scene.current.moves += 1
      setStatus(`${LIMB_LABELS[active.limb]} released. Catch another marked hold.`)
    }
    move.current = null
    setBusy(false); setTarget(null)
    setView(copyScene(scene.current))
  }
  const finishRef = useRef(finishMove)
  finishRef.current = finishMove

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    const oldOverflow = document.body.style.overflow
    const background = phone
      ? Array.from(phone.children).filter((child): child is HTMLElement =>
          child instanceof HTMLElement && !child.contains(dialog.current))
      : [document.getElementById("root")].filter((child): child is HTMLElement => child !== null)
    const previouslyInert = background.map(child => child.inert)
    background.forEach(child => { child.inert = true })
    document.body.style.overflow = "hidden"
    close.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose() }
      if (event.key !== "Tab") return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input, [tabindex='0']") ?? [])
        .filter(element => element.getClientRects().length > 0)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener("keydown", keydown, true)
    return () => {
      document.removeEventListener("keydown", keydown, true)
      document.body.style.overflow = oldOverflow
      background.forEach((child, i) => { child.inert = previouslyInert[i] })
      previousFocus?.focus()
    }
  }, [onClose, phone])

  useEffect(() => {
    let frame = 0, previous = 0, accumulator = 0
    const animate = (time: number) => {
      accumulator += previous ? Math.min(50, time - previous) : 0
      previous = time
      while (accumulator >= 1000 / 60) {
        step(scene.current, move.current ?? undefined)
        if (move.current?.frames !== undefined && --move.current.frames <= 0) finishRef.current(move.current.hold)
        accumulator -= 1000 / 60
      }
      setView(copyScene(scene.current))
      frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [])

  function position(event: React.PointerEvent<SVGSVGElement>): Point {
    const matrix = svg.current?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return { x: point.x, y: point.y }
  }
  function begin(limb: Limb, point: Point, pointer?: number) {
    if (move.current || scene.current.won || scene.current.fallen) return false
    move.current = { limb, target: point, pointer, before: copyScene(scene.current) }
    releaseGrip(scene.current, limb)
    setSelected(limb); setBusy(true); setTarget(point)
    setStatus(`Moving ${LIMB_LABELS[limb].toLowerCase()}…`)
    return true
  }
  function reach(hold: number) {
    if (!begin(selected, gripPoint(selected, hold, level))) return
    Object.assign(move.current!, { hold, frames: 65 })
  }
  function cancelMove() {
    if (move.current) scene.current = move.current.before
    move.current = null; gesture.current = null; setBusy(false); setTarget(null); setStatus(INTRO)
    setView(copyScene(scene.current))
  }
  function reset() {
    move.current = null; gesture.current = null; history.current = []; scene.current = createScene(level)
    setBusy(false); setSelected("leftHand"); setTarget(null); setStatus(INTRO); setView(copyScene(scene.current))
  }
  function undo() {
    if (move.current) cancelMove()
    const previous = history.current.pop()
    if (previous) { scene.current = previous; setStatus("Move undone. Try a different hold."); setView(copyScene(previous)) }
  }

  const p = view.joints
  const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const shoulders = midpoint(p.leftShoulder, p.rightShoulder), hips = midpoint(p.leftHip, p.rightHip)
  const torsoLength = distance(shoulders, hips) || 1
  const head = { x: shoulders.x + (shoulders.x - hips.x) / torsoLength * 36, y: shoulders.y + (shoulders.y - hips.y) / torsoLength * 36 }
  const points = (...values: Point[]) => values.map(value => `${value.x},${value.y}`).join(" ")
  const chains = [
    [p.leftShoulder, p.leftElbow, p.leftHand], [p.rightShoulder, p.rightElbow, p.rightHand],
    [p.leftHip, p.leftKnee, p.leftFoot], [p.rightHip, p.rightKnee, p.rightFoot],
  ]

  return createPortal(
    <div className="climb-overlay" data-horizontal-swipe onPointerDown={event => event.stopPropagation()} onPointerUp={event => event.stopPropagation()}>
      <div className="climb-dialog" role="dialog" aria-modal="true" aria-labelledby="climb-title" ref={dialog}>
        <header className="climb-header">
          <div><span className="climb-eyebrow">{gym.toUpperCase()} · PLAYGROUND</span><h2 id="climb-title">Find your way up.</h2></div>
          <button className="climb-close" aria-label="Close climbing playground" ref={close} onClick={onClose}>×</button>
        </header>
        <div className="climb-content">
          <div className="climb-stage">
            <div className="climb-badge">{name} <span>{grade}</span></div>
            {imageFailed ? <div className="climb-image-error">The wall photo could not load. Close and reopen the playground to retry.</div> :
              <svg ref={svg} className="climb-wall" viewBox={level.viewBox.join(" ")} preserveAspectRatio="xMidYMid meet" aria-label={`Interactive ${level.color.toLowerCase()} climbing route`} data-route-id={level.routeId} data-horizontal-swipe
                onPointerDown={event => {
                  event.preventDefault()
                  if (move.current || !event.isPrimary || event.button !== 0 || view.won || view.fallen) return
                  const point = position(event)
                  const limb = [...LIMBS].sort((a, b) => distance(p[a], point) - distance(p[b], point))[0]
                  // Delay lifting until a drag: tapping an occupied hold must
                  // move the selected limb, not accidentally lift its occupant.
                  gesture.current = { pointer: event.pointerId, start: point, limb: distance(p[limb], point) <= 55 ? limb : undefined }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerMove={event => {
                  const pending = gesture.current
                  if (pending?.pointer !== event.pointerId) return
                  const point = position(event)
                  if (!move.current && pending.limb && distance(pending.start, point) > 12) begin(pending.limb, point, event.pointerId)
                  if (move.current?.pointer !== event.pointerId) return
                  move.current.target = point; setTarget(point)
                }}
                onPointerUp={event => {
                  if (!event.isPrimary) return
                  const active = move.current
                  const pending = gesture.current
                  gesture.current = null
                  if (active?.pointer === event.pointerId) {
                    active.pointer = undefined
                    const hold = nearestHold(position(event), level)
                    if (hold) { active.target = gripPoint(active.limb, hold.id, level); active.hold = hold.id; active.frames = 45; setTarget(active.target) }
                    else finishMove()
                  } else if (!active && pending?.pointer === event.pointerId && distance(pending.start, position(event)) <= 12) {
                    const hold = nearestHold(position(event), level); if (hold) reach(hold.id)
                  }
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
                }}
                onPointerCancel={event => { if (gesture.current?.pointer === event.pointerId) cancelMove() }}
                onLostPointerCapture={() => { if (move.current?.pointer !== undefined) cancelMove() }}>
                <image href={wallUrl} width={level.width} height={level.height} />
                {level.holds.map(hold => <g key={hold.id} role="button" tabIndex={0} aria-label={`${hold.finish ? "Finish hold" : `${level.color} hold`} ${hold.id}`} data-hold={hold.id}
                  onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); reach(hold.id) } }}>
                  <circle className={`climb-hold ${Object.values(view.grips).includes(hold.id) ? "is-gripped" : ""}`} cx={hold.x} cy={hold.y} r={hold.radius + 8} />
                  {hold.finish && <g className="climb-flag" transform={`translate(${hold.x + 47} ${hold.y - 39})`} aria-hidden="true"><path d="M0 49V0L39 9 0 23" /><text x="48" y="20">FINISH</text></g>}
                </g>)}
                {target && <g className="climb-target" aria-hidden="true"><line x1={p[selected].x} y1={p[selected].y} x2={target.x} y2={target.y} /><circle cx={target.x} cy={target.y} r="23" /></g>}
                <g className="climb-person" aria-hidden="true">
                  {chains.map((chain, i) => <polyline key={`outline-${i}`} className="climb-limb-outline" points={points(...chain)} />)}
                  {chains.map((chain, i) => <polyline key={i} className={i < 2 ? "climb-arm" : "climb-leg"} points={points(...chain)} />)}
                  <polygon className="climb-shirt" points={points(p.leftShoulder, p.rightShoulder, p.rightHip, p.leftHip)} />
                  <line className="climb-waist" x1={p.leftHip.x} y1={p.leftHip.y} x2={p.rightHip.x} y2={p.rightHip.y} />
                  <circle className="climb-head" cx={head.x} cy={head.y} r="25" />
                  <path className="climb-hair" d={`M${head.x - 23},${head.y - 7} Q${head.x - 18},${head.y - 37} ${head.x + 12},${head.y - 23} L${head.x + 24},${head.y - 7} Q${head.x + 2},${head.y - 20} ${head.x - 23},${head.y - 7}`} />
                  <circle fill="#263b4b" cx={head.x + 10} cy={head.y + 1} r="3.3" />
                </g>
                {LIMBS.map(limb => <g key={limb} className={`climb-grip ${limb === selected ? "is-selected" : ""}`} data-limb={limb}>
                  <circle className="climb-grip-halo" cx={p[limb].x} cy={p[limb].y} r="26" />
                  <circle className={limb.endsWith("Foot") ? "climb-shoe" : "climb-hand"} cx={p[limb].x} cy={p[limb].y} r={limb.endsWith("Foot") ? 16 : 13} />
                </g>)}
              </svg>}
            {(view.won || view.fallen) && <div className="climb-outcome" role="status">
              <span>{view.won ? "✦" : "↺"}</span><h3>{view.won ? "You found your beta!" : "Try another move."}</h3>
              <p>{view.won ? `${view.moves} moves to the flag.` : "Undo the release, or start again."}</p>
              <button onClick={view.won ? reset : undo}>{view.won ? "Climb again" : "Undo last move"}</button>
            </div>}
          </div>
          <aside className="climb-controls">
            <div className="climb-goal"><span>THE CHALLENGE</span><h3>A little reach.<br />A new possibility.</h3><p>Use the marked holds to get a hand to the flag.</p></div>
            <div className="climb-instruction"><b>Choose a limb, then tap a hold.</b><span>Or drag the climber’s hands and feet.</span></div>
            <div className="climb-limb-picker" aria-label="Choose a limb">
              {LIMBS.map((limb, index) => <button key={limb} type="button" aria-pressed={selected === limb} disabled={busy || view.won || view.fallen || imageFailed} onClick={() => setSelected(limb)}><span aria-hidden="true">{index < 2 ? "↗" : "↘"}</span>{LIMB_LABELS[limb]}</button>)}
            </div>
            <p className="climb-status" role="status">{status}</p>
            <div className="climb-tools"><span><b>{view.moves}</b> moves</span><button disabled={!history.current.length || busy} onClick={undo}>↶ Undo</button><button onClick={reset}>↻ Reset</button></div>
            <button className="climb-release" disabled={busy || view.won || view.fallen || view.grips[selected] === null || imageFailed} onClick={() => { if (begin(selected, p[selected])) finishMove() }}>Release {LIMB_LABELS[selected].toLowerCase()}</button>
            <small className="climb-note">2D practice line · Game start and finish.</small>
          </aside>
        </div>
      </div>
    </div>, phone ?? document.body,
  )
}
