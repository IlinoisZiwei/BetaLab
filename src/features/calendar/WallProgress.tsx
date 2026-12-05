import { useEffect, useState } from "react"

const MAX_HOLDS = 12
const SKIN = "#F6CDB0", HAIR = "#4A2C22", INK = "#20384F", SHIRT = "#D66A25", PINK = "#E86A8A"

type Pt = [number, number]
type Pose = { n: Pt; h: Pt; le: Pt; lh: Pt; re: Pt; rh: Pt; lk: Pt; lf: Pt; rk: Pt; rf: Pt }
// Hips at 0,0. "climb" reaches up and right to the next hold; "top" is both arms up.
const POSES: Record<"climb" | "top", Pose> = {
  climb: { n: [4, -38], h: [7, -53], le: [-14, -36], lh: [-21, -54], re: [15, -58], rh: [24, -78], lk: [-13, 20], lf: [-6, 40], rk: [19, -6], rf: [15, 16] },
  top: { n: [0, -38], h: [0, -53], le: [-15, -53], lh: [-25, -70], re: [15, -53], rh: [25, -70], lk: [-6, 22], lf: [-8, 42], rk: [6, 22], rf: [8, 42] },
}

function Limb({ a, b, color, width }: { a: Pt; b: Pt; color: string; width: number }) {
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
}

function Climber({ pose }: { pose: Pose }) {
  const { n, h } = pose
  const ls: Pt = [n[0] - 7, n[1] + 5], rs: Pt = [n[0] + 7, n[1] + 5]
  return <g>
    <Limb a={[-5, 0]} b={pose.lk} color={INK} width={10} /><Limb a={pose.lk} b={pose.lf} color={INK} width={9} />
    <Limb a={[5, 0]} b={pose.rk} color={INK} width={10} /><Limb a={pose.rk} b={pose.rf} color={INK} width={9} />
    <ellipse cx={pose.lf[0]} cy={pose.lf[1] + 2} rx="7" ry="4" fill={PINK} />
    <ellipse cx={pose.rf[0]} cy={pose.rf[1] + 2} rx="7" ry="4" fill={PINK} />
    <Limb a={[0, -2]} b={n} color={SHIRT} width={21} />
    <rect x="6" y="-8" width="9" height="11" rx="4" fill="#fff" stroke="#f3b8c8" />
    <Limb a={ls} b={pose.le} color={SHIRT} width={8.5} /><Limb a={pose.le} b={pose.lh} color={SKIN} width={7} />
    <Limb a={rs} b={pose.re} color={SHIRT} width={8.5} /><Limb a={pose.re} b={pose.rh} color={SKIN} width={7} />
    <circle cx={pose.lh[0]} cy={pose.lh[1]} r="4.3" fill="#fff" />
    <circle cx={pose.rh[0]} cy={pose.rh[1]} r="4.3" fill="#fff" />
    <g className="wall-tail" style={{ transformOrigin: `${h[0] - 9}px ${h[1] - 6}px` }}>
      <path d={`M${h[0] - 8} ${h[1] - 8} q-14 4 -13 18 q1 12 -5 20 q12 -2 15 -14 q3 -12 3 -24z`} fill={HAIR} />
      <circle cx={h[0] - 9} cy={h[1] - 7} r="3.2" fill={PINK} />
    </g>
    <circle cx={h[0]} cy={h[1]} r="11.5" fill={SKIN} />
    <path d={`M${h[0] - 12} ${h[1] + 2} q-1 -15 12 -15 q12 0 12 13 q-6 -7 -12 -7 q-4 5 -12 9z`} fill={HAIR} />
    <ellipse className="wall-eye" cx={h[0] + 4.5} cy={h[1] + 1.5} rx="1.5" ry="2" fill={INK} />
    <ellipse className="wall-eye" cx={h[0] - 2} cy={h[1] + 1.5} rx="1.5" ry="2" fill={INK} />
    <circle cx={h[0] + 7.5} cy={h[1] + 5} r="2.4" fill="#F49AB0" opacity=".8" />
    <circle cx={h[0] - 5.5} cy={h[1] + 5} r="2.4" fill="#F49AB0" opacity=".8" />
    <path d={`M${h[0]} ${h[1] + 6} q2 2.2 4 0`} stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
  </g>
}

// One blob-shaped hold per step on a diagonal route; the text under the picture carries the numbers.
function hold(index: number, steps: number): Pt {
  const t = index / steps
  return [36 + t * 232, 132 - t * 42 + (index % 2 ? -6 : 4)]
}
const blob = (r: number) => `M${-r} 0 C${-r} ${-r * .9} ${r * .6} ${-r * 1.1} ${r} ${-r * .2} C${r * 1.2} ${r * .7} ${-r * .3} ${r * 1.1} ${-r} 0Z`
const TEXTURE: [number, number, number, number][] = [
  [22, 30, 4, 20], [70, 18, 3, 80], [118, 40, 4, 140], [160, 16, 3, 30], [214, 34, 4, 200], [262, 20, 3, 60],
  [20, 70, 3, 250], [190, 60, 3, 110], [96, 64, 3, 300], [300, 40, 3, 170], [140, 92, 3, 0], [60, 104, 3, 90],
]

export function WallProgress({ days, month, goal }: { days: number; month: string; goal: number }) {
  const steps = Math.min(goal, MAX_HOLDS)
  const clamped = Math.min(days, goal)
  const target = Math.round((clamped / goal) * steps)
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(target))
    return () => cancelAnimationFrame(id)
  }, [target])
  const done = days >= goal
  const foot = hold(Math.min(shown, steps), steps)
  const top = hold(steps, steps)
  const S = 0.62
  return (
    <section className={`wall-progress${done ? " is-done" : ""}`} aria-label={`Wall progress for ${month}`}>
      <svg viewBox="0 0 320 150" role="img"
        aria-label={`${clamped} of ${goal} climbing days this month${done ? ", top of the wall" : ""}`}>
        <defs>
          <linearGradient id="wall-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#dcebfa" />
          </linearGradient>
          <clipPath id="wall-clip"><rect x="0" y="0" width="320" height="150" rx="20" /></clipPath>
        </defs>
        <g clipPath="url(#wall-clip)">
          <rect width="320" height="150" fill="url(#wall-sky)" />
          {TEXTURE.map(([x, y, r, rot], i) => <path key={i} d={blob(r)} transform={`translate(${x} ${y}) rotate(${rot})`} fill="#c6d1dc" opacity=".35" />)}
          <rect y="140" width="320" height="10" fill="#f3b8c8" />
          {Array.from({ length: steps }, (_, i) => {
            const [x, y] = hold(i, steps)
            return <path key={i} d={blob(7)} transform={`translate(${x} ${y}) rotate(${i * 47})`}
              className={`wall-hold${i <= shown ? " is-used" : ""}`} />
          })}
          <g transform={`translate(${top[0] + 18} ${top[1] + 6})`}>
            <line x1="0" y1="0" x2="0" y2="-30" stroke={INK} strokeWidth="3" strokeLinecap="round" />
            <path d="M0 -30 l18 6 l-18 6z" fill={SHIRT} />
          </g>
          <g className="wall-climber" style={{ transform: `translate(${foot[0] + 4}px, ${foot[1] - 42 * S}px)` }}>
            <g className="wall-bob" transform={`scale(${S})`}><Climber pose={done ? POSES.top : POSES.climb} /></g>
          </g>
          {done && <g className="wall-burst" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} r="3.2" className={`burst-${i}`} cx={top[0]} cy={top[1] - 52} />)}
          </g>}
        </g>
      </svg>
      <p>{done ? "Top of the wall! You hit your goal." : <><strong>{clamped}</strong> of {goal} climbing days</>}</p>
    </section>
  )
}
