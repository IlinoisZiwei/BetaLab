import { useEffect, useState } from "react"

export const DEFAULT_GOAL = 8
export const MIN_GOAL = 1
export const MAX_GOAL = 31
const MAX_HOLDS = 12

// The climber moves up one step as the month fills; the climber's position is only
// decoration, so the text below the picture carries the real numbers.
function hold(index: number, steps: number) {
  const step = index / steps
  return { x: 32 + step * 236, y: 98 - step * 36 + (index % 2 ? -7 : 5) }
}

export function WallProgress({ days, month, goal, onGoalChange }: {
  days: number
  month: string
  goal: number
  onGoalChange: (goal: number) => void
}) {
  const steps = Math.min(goal, MAX_HOLDS)
  const clamped = Math.min(days, goal)
  const target = Math.round((clamped / goal) * steps)
  const [shown, setShown] = useState(0)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target))
    return () => cancelAnimationFrame(id)
  }, [target])
  const at = hold(Math.min(shown, steps), steps)
  const top = hold(steps, steps)
  const done = days >= goal
  const left = goal - clamped
  const change = (next: number) => onGoalChange(Math.min(MAX_GOAL, Math.max(MIN_GOAL, next)))
  return (
    <section className={`wall-progress${done ? " is-done" : ""}`} aria-label={`Wall progress for ${month}`}>
      <svg viewBox="0 0 320 112" role="img"
        aria-label={`${clamped} of ${goal} climbing days this month${done ? ", top of the wall" : ""}`}>
        <rect x="2" y="2" width="316" height="108" rx="18" className="wall-bg" />
        {Array.from({ length: steps }, (_, i) => {
          const p = hold(i, steps)
          return <ellipse key={i} cx={p.x} cy={p.y} rx="6.5" ry="4.6"
            transform={`rotate(${i % 2 ? -18 : 14} ${p.x} ${p.y})`}
            className={`wall-hold${i <= target ? " is-used" : ""}`} />
        })}
        <g className="wall-flag" transform={`translate(${top.x + 22} ${top.y + 2})`}>
          <line x1="0" y1="2" x2="0" y2="-26" />
          <path d="M0 -26 l17 6 l-17 6z" />
        </g>
        <g className="wall-climber" style={{ transform: `translate(${at.x}px, ${at.y + 3}px)` }}>
          <g className="wall-bob">
            <path d="M-3 -18 L-8 0 M3 -18 L9 -5" className="wc-leg" />
            <rect x="-7" y="-35" width="14" height="19" rx="6" className="wc-top" />
            <path d="M-5 -31 L-11 -47 M5 -31 L10 -43" className="wc-arm" />
            <circle cx="-11" cy="-48" r="2.6" className="wc-skin" />
            <circle cx="10" cy="-44" r="2.6" className="wc-skin" />
            <ellipse cx="9.5" cy="-41" rx="3.2" ry="5.2" transform="rotate(-24 9.5 -41)" className="wc-hair" />
            <circle cx="0" cy="-43" r="8.2" className="wc-skin" />
            <path d="M-8.2 -43 a8.2 8.2 0 0 1 16.4 0 q-8 -3.2 -16.4 0z" className="wc-hair" />
            <circle cx="-2.7" cy="-42" r="1" className="wc-eye" />
            <circle cx="2.7" cy="-42" r="1" className="wc-eye" />
          </g>
        </g>
        {done && <g className="wall-burst" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} r="3" className={`burst-${i}`}
            cx={top.x} cy={top.y - 36} />)}
        </g>}
      </svg>
      <p>{done ? "Top of the wall! You hit your goal." :
        <><strong>{clamped}</strong> of {goal} climbing days · {left} to the top</>}</p>
      <div className="wall-goal">
        {editing ? <>
          <span id="wall-goal-label">Monthly goal</span>
          <button type="button" aria-label="Fewer days" disabled={goal <= MIN_GOAL} onClick={() => change(goal - 1)}>−</button>
          <output aria-labelledby="wall-goal-label">{goal} days</output>
          <button type="button" aria-label="More days" disabled={goal >= MAX_GOAL} onClick={() => change(goal + 1)}>+</button>
          <button type="button" className="wall-goal-done" onClick={() => setEditing(false)}>Done</button>
        </> : <button type="button" className="wall-goal-edit" onClick={() => setEditing(true)}>
          Goal: {goal} days a month · Change
        </button>}
      </div>
    </section>
  )
}
