import { useState } from "react"
import { MAX_GOAL, MIN_GOAL, readGoal, writeGoal } from "./goal"

export function ClimbingGoalSetting({ userId }: { userId: string }) {
  const [goal, setGoal] = useState(() => readGoal(userId))
  return <section className="profile-edit-section"><h2>Climbing goal</h2>
    <label className="privacy-setting">Climbing days each month
      <select value={goal} onChange={(event) => {
        const next = Number(event.target.value)
        setGoal(next)
        writeGoal(userId, next)
      }}>
        {Array.from({ length: MAX_GOAL - MIN_GOAL + 1 }, (_, i) => MIN_GOAL + i).map((value) =>
          <option key={value} value={value}>{value} {value === 1 ? "day" : "days"}</option>)}
      </select>
    </label>
    <p className="setting-description">The climber on My Calendar reaches the top of the wall when you hit this goal. Saved on this device.</p>
  </section>
}
