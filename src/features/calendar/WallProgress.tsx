import { useEffect, useState } from "react"

export const WALL_GOAL = 8

// One hold per climbing day: the climber moves up the wall as the month fills.
// Position is only decoration; the text below the picture carries the numbers.
function hold(index: number) {
  const step = index / WALL_GOAL
  return { x: 32 + step * 236, y: 98 - step * 36 + (index % 2 ? -7 : 5) }
}

export function WallProgress({ days, month }: { days: number; month: string }) {
  const clamped = Math.min(days, WALL_GOAL)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(clamped))
    return () => cancelAnimationFrame(id)
  }, [clamped])
  const at = hold(shown)
  const done = days >= WALL_GOAL
  const left = WALL_GOAL - clamped
  return (
    <section className={`wall-progress${done ? " is-done" : ""}`} aria-label={`Wall progress for ${month}`}>
      <svg viewBox="0 0 320 112" role="img"
        aria-label={`${clamped} of ${WALL_GOAL} climbing days this month${done ? ", top of the wall" : ""}`}>
        <rect x="2" y="2" width="316" height="108" rx="18" className="wall-bg" />
        {Array.from({ length: WALL_GOAL + 1 }, (_, i) => {
          const p = hold(i)
          return <ellipse key={i} cx={p.x} cy={p.y} rx={i === WALL_GOAL ? 0 : 6.5} ry="4.6"
            transform={`rotate(${i % 2 ? -18 : 14} ${p.x} ${p.y})`}
            className={`wall-hold${i <= clamped ? " is-used" : ""}`} />
        })}
        <g className="wall-flag" transform={`translate(${hold(WALL_GOAL).x + 22} ${hold(WALL_GOAL).y + 2})`}>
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
            cx={hold(WALL_GOAL).x} cy={hold(WALL_GOAL).y - 36} />)}
        </g>}
      </svg>
      <p>{done ? "Top of the wall! You climbed all month." :
        <><strong>{clamped}</strong> of {WALL_GOAL} climbing days · {left} to the top</>}</p>
    </section>
  )
}
