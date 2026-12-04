import { useEffect, useRef, useState } from "react"
import { AppButton } from "../../components/Controls"
import type { useChallenge } from "./useChallenge"

type Props = {
  challenge: ReturnType<typeof useChallenge>
  gymId: string
  grade: string | null
  openRoute: (id: string) => void
}

export function ChallengeCard({ challenge, gymId, grade, openRoute }: Props) {
  const { current, busy, ready, error, draw, retry } = challenge
  const [motionEnabled, setMotionEnabled] = useState(false)
  const [motionMessage, setMotionMessage] = useState("")
  const lastShake = useRef(0)
  const mobileMotion = typeof DeviceMotionEvent !== "undefined" && navigator.maxTouchPoints > 0

  useEffect(() => {
    if (!motionEnabled || current || busy || !ready) return
    function shake(event: DeviceMotionEvent) {
      const acceleration = event.acceleration
      const measured = acceleration?.x != null || acceleration?.y != null || acceleration?.z != null
      const reading = measured ? acceleration : event.accelerationIncludingGravity
      if (!reading) return
      const force = Math.hypot(reading.x ?? 0, reading.y ?? 0, reading.z ?? 0)
      const now = Date.now()
      if (force < (measured ? 14 : 24) || now - lastShake.current < 1500) return
      lastShake.current = now
      setMotionEnabled(false)
      void draw(gymId, grade)
    }
    window.addEventListener("devicemotion", shake)
    return () => window.removeEventListener("devicemotion", shake)
  }, [motionEnabled, current, busy, ready, gymId, grade, draw])

  async function enableMotion() {
    const events = DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<"granted" | "denied">
    }
    try {
      if (!window.isSecureContext || (events.requestPermission && await events.requestPermission() !== "granted")) {
        setMotionMessage("Motion access is unavailable. You can still use Draw a route.")
        return
      }
      setMotionMessage("")
      setMotionEnabled(true)
    } catch {
      setMotionMessage("Motion access is unavailable. You can still use Draw a route.")
    }
  }

  return (
    <section className="climb-challenge" aria-label="Climbing challenge">
      <div className="challenge-header">
        <div>
          <h2>Route Challenge</h2>
          <p>{current ? "Your challenge is in progress." : "One route at a time. Finish it to unlock the next."}</p>
        </div>
        <span className="challenge-emblem" aria-hidden="true">{current ? "⚡" : "🎲"}</span>
      </div>
      {current && (
        <div className="challenge-assignment">
          <div><strong>{current.route}</strong><span>{current.gym}</span></div>
          <span className="challenge-grade">{current.grade}</span>
        </div>
      )}
      <div className="challenge-actions">
        {current ? (
          <AppButton className="challenge-cta" onClick={() => openRoute(current.route_id)}>
            View challenge route <span aria-hidden="true">→</span>
          </AppButton>
        ) : (
          <AppButton className="challenge-cta" disabled={!ready || busy} onClick={() => {
            setMotionEnabled(false)
            void draw(gymId, grade)
          }}>
            {busy ? "Drawing a route…" : ready ? "Draw a route" : "Loading challenge…"}
            <span aria-hidden="true">→</span>
          </AppButton>
        )}
        {!current && mobileMotion && !motionEnabled && ready && (
          <button className="challenge-alternative" type="button" disabled={busy} onClick={() => void enableMotion()}>
            Try shake to draw
          </button>
        )}
      </div>
      {motionEnabled && !current && <p role="status">Shake your phone to draw a route.</p>}
      {motionMessage && !current && <p role="status">{motionMessage}</p>}
      {error && <div className="challenge-error" role="alert">
        <p>{error}</p>
        {!ready && <button className="challenge-alternative" type="button" onClick={retry}>Retry</button>}
      </div>}
    </section>
  )
}
