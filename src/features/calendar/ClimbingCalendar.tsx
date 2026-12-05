import { useEffect, useRef, useState, type FormEvent } from "react"
import { api, type Gym, type Route, type Session, type UserVideo } from "../../api"
import { VideoThumbnail } from "../../components/Media"
import { gradeTier, gradeTiers, hardestGrade } from "./gradeTier"
import { DEFAULT_GOAL, MAX_GOAL, MIN_GOAL, WallProgress } from "./WallProgress"

type Entry = {
  id: string
  day: string
  gym_id: string
  gym: string
  route_id: string | null
  route: string | null
  grade: string | null
  has_photo: boolean
}
type CalendarData = {
  entries: Entry[]
  uploads: { day: string; gym: string; count: number; routes: number }[]
  first_visits: { gym_id: string; day: string }[]
  years: number[]
}

const logPath = "/me/climbing-log"
const dayKey = (date: Date) => date.toISOString().slice(0, 10)
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const dateFormat = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" })
const monthFormat = new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" })
const metricLabels = ["Climbing days", "Routes sent", "Gyms unlocked", "Video uploads"] as const
const photoUrl = (id: string) => `/api${logPath}/${id}/photo`

function newEntryId() {
  // getRandomValues also works on an HTTP LAN preview.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}

function monthlyActivity(data: CalendarData | null, month: string) {
  const entries = data?.entries.filter((entry) => entry.day.startsWith(month)) ?? []
  const uploads = data?.uploads.filter((entry) => entry.day.startsWith(month)) ?? []
  const climbingDays = new Set(entries.map((entry) => entry.day))
  const completed = new Map<string, string>()
  for (const entry of entries) {
    if (entry.route_id) completed.set(entry.route_id, entry.grade || "Unrated")
  }
  const newGymIds = new Set(data?.first_visits.filter((visit) => visit.day.startsWith(month)).map((visit) => visit.gym_id))
  return {
    entries, uploads, climbingDays, completed, newGymIds,
    totals: [
      climbingDays.size,
      completed.size,
      newGymIds.size,
      uploads.reduce((total, entry) => total + entry.count, 0),
    ] as const,
  }
}

function MonthChange({ value, previous }: { value: number; previous?: number }) {
  if (previous === undefined) return <span className="calendar-stat-change" aria-hidden="true">—</span>
  const change = value - previous
  const direction = change > 0 ? "up" : change < 0 ? "down" : "flat"
  return (
    <span className="calendar-stat-change" data-direction={direction}>
      <span aria-hidden="true">{change > 0 ? `↑ +${change}` : change < 0 ? `↓ −${Math.abs(change)}` : "– 0"}</span>
      <span className="sr-only">
        {change === 0 ? "No change" : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"}`} compared with the previous month
      </span>
    </span>
  )
}

export function ClimbingCalendar({
  session,
  catalog,
  videos = [],
  openVideo,
}: {
  session: Session
  catalog: { gyms: Gym[]; routes: Route[] } | null
  videos?: UserVideo[]
  openVideo?: (video: UserVideo) => void
}) {
  const [year, setYear] = useState(() => new Date().getUTCFullYear())
  const [month, setMonth] = useState(() => new Date().getUTCMonth())
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()))
  const [calendar, setCalendar] = useState<{ year: number; data: CalendarData } | null>(null)
  const [previousCalendar, setPreviousCalendar] = useState<{ year: number; data: CalendarData } | null>(null)
  const [comparisonError, setComparisonError] = useState(false)
  const [requestVersion, setRequestVersion] = useState(0)
  const [loadError, setLoadError] = useState("")
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [gymId, setGymId] = useState("")
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [feedback, setFeedback] = useState("")
  const [mutationError, setMutationError] = useState("")
  const [busy, setBusy] = useState(false)
  const goalKey = `betalab.wallGoal.${session.user.id}`
  const [goal, setGoal] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(goalKey))
      return Number.isInteger(saved) && saved >= MIN_GOAL && saved <= MAX_GOAL ? saved : DEFAULT_GOAL
    } catch { return DEFAULT_GOAL }
  })
  function changeGoal(next: number) {
    setGoal(next)
    try { localStorage.setItem(goalKey, String(next)) } catch { /* the goal still works this visit */ }
  }
  const entryId = useRef<string | null>(null)
  const mutation = useRef(false)
  const swipe = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoadError("")
    setLoading(true)
    api<CalendarData>(`${logPath}?year=${year}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setCalendar({ year, data })
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setLoadError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [session.user.id, year, requestVersion])

  useEffect(() => {
    if (month !== 0 || year <= 2000) return
    const controller = new AbortController()
    setComparisonError(false)
    setPreviousCalendar(null)
    api<CalendarData>(`${logPath}?year=${year - 1}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setPreviousCalendar({ year: year - 1, data })
      })
      .catch(() => {
        if (!controller.signal.aborted) setComparisonError(true)
      })
    return () => controller.abort()
  }, [session.user.id, year, month, requestVersion])

  function selectDay(day: string) {
    entryId.current = null
    setSelectedDay(day)
    setConfirmRemove(null)
    setMutationError("")
  }

  function showMonth(nextMonth: number, nextYear = year) {
    const firstDay = new Date(Date.UTC(nextYear, nextMonth, 1))
    const today = new Date()
    setYear(firstDay.getUTCFullYear())
    setMonth(firstDay.getUTCMonth())
    const currentMonth = dayKey(today).slice(0, 7) === dayKey(firstDay).slice(0, 7)
    selectDay(dayKey(currentMonth ? today : firstDay))
  }

  function selectYear(nextYear: number) {
    const now = new Date()
    showMonth(nextYear === now.getUTCFullYear() ? Math.min(month, now.getUTCMonth()) : month, nextYear)
  }

  function toggleForm() {
    setGymId("")
    setMutationError("")
    setFeedback("")
    setConfirmRemove(null)
    entryId.current = null
    setFormOpen((open) => !open)
  }

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.current) return
    const body = new FormData(event.currentTarget)
    const photo = body.get("photo")
    if (photo instanceof File && photo.size > MAX_PHOTO_BYTES) {
      setMutationError("Climbing photos must be 5 MB or smaller.")
      return
    }
    const day = String(body.get("day"))
    entryId.current ??= newEntryId()
    body.set("entry_id", entryId.current)
    if (!body.get("route_id")) body.delete("route_id")
    if (!(photo instanceof File) || !photo.size) body.delete("photo")
    mutation.current = true
    setBusy(true)
    setMutationError("")
    setFeedback("")
    try {
      await api(logPath, { method: "POST", body, csrf: session.csrf_token })
      const [entryYear, entryMonth] = day.split("-").map(Number)
      setYear(entryYear)
      setMonth(entryMonth - 1)
      selectDay(day)
      setFormOpen(false)
      entryId.current = null
      setFeedback("Climb logged.")
      setRequestVersion((value) => value + 1)
    } catch (error) {
      setMutationError((error as Error).message)
    } finally {
      mutation.current = false
      setBusy(false)
    }
  }

  async function removeEntry(id: string) {
    if (mutation.current) return
    mutation.current = true
    setBusy(true)
    setMutationError("")
    setFeedback("")
    try {
      await api(`${logPath}/${id}`, { method: "DELETE", csrf: session.csrf_token })
      setConfirmRemove(null)
      setFeedback("Entry removed.")
      setRequestVersion((value) => value + 1)
    } catch (error) {
      setMutationError((error as Error).message)
    } finally {
      mutation.current = false
      setBusy(false)
    }
  }

  const today = dayKey(new Date())
  const first = new Date(Date.UTC(year, month, 1))
  const monthKey = dayKey(first).slice(0, 7)
  const currentMonthKey = today.slice(0, 7)
  const data = calendar?.year === year ? calendar.data : null
  const { entries, uploads, climbingDays, completed, newGymIds, totals } = monthlyActivity(data, monthKey)
  const photos = entries.filter((entry) => entry.has_photo)
  const previousMonth = new Date(Date.UTC(year, month - 1, 1))
  const previousData = month === 0
    ? (previousCalendar?.year === year - 1 ? previousCalendar.data : null)
    : data
  const previousTotals = previousData
    ? monthlyActivity(previousData, dayKey(previousMonth).slice(0, 7)).totals
    : undefined
  const byGrade = new Map<string, number>()
  for (const grade of completed.values()) byGrade.set(grade, (byGrade.get(grade) ?? 0) + 1)
  const grades = [...byGrade].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  const newGyms = [...new Set(entries.filter((entry) => newGymIds.has(entry.gym_id)).map((entry) => entry.gym))]
  const years = [...new Set([year, Number(today.slice(0, 4)), ...(calendar?.data.years ?? [])])].sort((a, b) => b - a)
  const selectedEntries = entries.filter((entry) => entry.day === selectedDay)
  const selectedUploads = uploads.filter((entry) => entry.day === selectedDay)
  const selectedVideos = videos.filter((video) => new Date(video.created_at).toISOString().slice(0, 10) === selectedDay)
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const gymRoutes = catalog?.routes.filter((route) => route.gym_id === gymId).sort((a, b) => a.name.localeCompare(b.name)) ?? []

  return (
    <section className="my-calendar" aria-label="Climbing activity calendar">
      <header className="calendar-heading">
        <h2>My Calendar</h2>
        <label>Year <select value={year} onChange={(event) => selectYear(Number(event.target.value))}>
          {years.map((value) => <option key={value}>{value}</option>)}
        </select></label>
      </header>
      {data && <WallProgress days={totals[0]} month={dateFormat.format(first)} goal={goal} onGoalChange={changeGoal} />}
      <div className="calendar-month-navigation">
        <button type="button" aria-label="Previous month" disabled={year === 2000 && month === 0} onClick={() => showMonth(month - 1)}>‹</button>
        <h3 aria-live="polite">{dateFormat.format(first)}</h3>
        <button type="button" aria-label="Next month" disabled={monthKey >= currentMonthKey} onClick={() => showMonth(month + 1)}>›</button>
      </div>
      {loading && <p role="status">Loading climbing activity…</p>}
      {loadError && <p role="alert">{loadError} <button type="button" className="btn btn-outline" onClick={() => setRequestVersion((value) => value + 1)}>Try again</button></p>}

      {data && <section className="calendar-summary" aria-label="Monthly climbing summary">
        <header className="calendar-summary-heading">
          <h3>Monthly summary</h3>
          <span>
            {previousTotals ? `vs ${monthFormat.format(previousMonth)}` :
              year === 2000 && month === 0 ? "No earlier month" :
              comparisonError ? "Comparison unavailable" : "Loading comparison…"}
          </span>
        </header>
        <dl className="calendar-stats">
          {metricLabels.map((label, index) => (
            <div className="calendar-stat" key={label}>
              <dt>{label}</dt>
              <dd>
                <span className="calendar-stat-value">{totals[index].toLocaleString("en")}</span>
                <MonthChange value={totals[index]} previous={previousTotals?.[index]} />
              </dd>
            </div>
          ))}
        </dl>
        {grades.length > 0 && <div className="calendar-grades" aria-label="Routes sent by grade">
          {grades.map(([grade, value]) => <span key={grade}>{grade} <strong>{value}</strong></span>)}
        </div>}
        {newGyms.length > 0 && <p>First visits · {newGyms.join(" · ")}</p>}
      </section>}

      <section className="calendar-month-view" aria-label="Monthly activity" data-horizontal-swipe
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return
          event.stopPropagation()
          suppressClick.current = false
          swipe.current = { x: event.clientX, y: event.clientY, moved: false }
        }}
        onPointerMove={(event) => {
          const start = swipe.current
          if (!start) return
          const dx = event.clientX - start.x, dy = event.clientY - start.y
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            start.moved = true
            suppressClick.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
          }
        }}
        onPointerUp={(event) => {
          const start = swipe.current
          swipe.current = null
          if (!start?.moved) return
          const dx = event.clientX - start.x, dy = event.clientY - start.y
          if (Math.abs(dx) <= 45 || Math.abs(dx) <= Math.abs(dy) * 1.5) return
          if (dx < 0 && monthKey < currentMonthKey) showMonth(month + 1)
          if (dx > 0 && (year > 2000 || month > 0)) showMonth(month - 1)
        }}
        onPointerCancel={() => { swipe.current = null }}
        onClickCapture={(event) => {
          if (!suppressClick.current) return
          event.preventDefault()
          event.stopPropagation()
          suppressClick.current = false
        }}
      >
        <div className="calendar-weekdays" aria-hidden="true">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="calendar-month-grid">
          {Array.from({ length: first.getUTCDay() }, (_, index) => <span key={`blank-${index}`} />)}
          {Array.from({ length: daysInMonth }, (_, index) => {
            const day = `${monthKey}-${String(index + 1).padStart(2, "0")}`
            const count = uploads.filter((entry) => entry.day === day).reduce((total, entry) => total + entry.count, 0)
            const climbed = climbingDays.has(day)
            const top = climbed ? hardestGrade(entries.filter((entry) => entry.day === day).map((entry) => entry.grade)) : null
            const tier = climbed ? (gradeTier(top) ?? "visit") : "none"
            return <button key={day} type="button"
              className={`calendar-day tier-${tier}${count > 0 ? " has-video" : ""}${day === today ? " is-today" : ""}`}
              aria-pressed={selectedDay === day}
              aria-label={`${day}, ${count} video uploads${climbed ? `, climb logged${top ? `, hardest ${top}` : ""}` : ""}`}
              onClick={() => selectDay(day)}>
              <span>{index + 1}</span>{top && <small aria-hidden="true">{top}</small>}
            </button>
          })}
        </div>
      </section>
      <div className="calendar-legend" aria-label="Legend">
        {gradeTiers.map(({ tier, label }) => <span key={tier}><i className={`calendar-swatch tier-${tier}`} />{label}</span>)}
        <span><i className="calendar-swatch tier-visit" />Gym visit</span>
        <span><i className="calendar-swatch has-video" />Video uploaded</span>
      </div>

      <section className="calendar-detail" aria-label="Selected day">
        <div className="calendar-detail-header">
          <h3>{selectedDay}</h3>
          <button type="button" className="btn btn-outline" onClick={toggleForm}
            disabled={busy || (!formOpen && (!catalog?.gyms.length || selectedDay > today))}
            aria-expanded={formOpen}>{formOpen ? "Cancel" : "Log a climb"}</button>
        </div>
        {formOpen && <form key={selectedDay} className="calendar-entry-form" onSubmit={(event) => void saveEntry(event)}
          onChange={() => { entryId.current = null }}>
          <fieldset disabled={busy}>
            <label>Date<input type="date" name="day" defaultValue={selectedDay} min="2000-01-01" max={today} required /></label>
            <label>Gym<select name="gym_id" value={gymId} required onChange={(event) => setGymId(event.target.value)}>
              <option value="">Select a gym</option>
              {catalog?.gyms.map((gym) => <option key={gym.id} value={gym.id}>{gym.name}</option>)}
            </select></label>
            <label>Route sent<select key={gymId} name="route_id" disabled={!gymId}>
              <option value="">Gym visit only</option>
              {gymRoutes.map((route) => <option key={route.id} value={route.id}>{route.name} · {route.grade}</option>)}
            </select></label>
            <label>Climbing photo <small>Optional · JPEG, PNG or WebP · Up to 5 MB</small>
              <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
            </label>
            <button className="btn btn-solid" type="submit">{busy ? "Saving…" : "Save climb"}</button>
          </fieldset>
        </form>}
        {mutationError && <p role="alert">{mutationError}</p>}
        {feedback && <p role="status">{feedback}</p>}
        {data && selectedEntries.length === 0 && selectedUploads.length === 0 && <p>No climbs or uploads recorded this day.</p>}
        {selectedEntries.length > 0 && <ul className="calendar-entry-list">
          {selectedEntries.map((entry) => <li key={entry.id}>
            <span className={`calendar-grade-pill tier-${gradeTier(entry.grade) ?? "visit"}`} aria-hidden="true">{entry.grade ?? "·"}</span>
            <div><strong>{entry.route ?? "Gym visit"}</strong><small>{entry.gym}{entry.grade && ` · ${entry.grade}`}</small></div>
            {confirmRemove === entry.id ? <span className="calendar-remove-actions">
              <button type="button" disabled={busy} onClick={() => void removeEntry(entry.id)}>Confirm remove</button>
              <button type="button" disabled={busy} onClick={() => setConfirmRemove(null)}>Keep</button>
            </span> : <button type="button" onClick={() => setConfirmRemove(entry.id)} aria-label={`Remove ${entry.route ?? entry.gym} entry`}>Remove</button>}
          </li>)}
        </ul>}
        {selectedVideos.length > 0 && openVideo ? <div className="calendar-day-videos">
          <p>Videos uploaded this day</p>
          <div>
            {selectedVideos.map((video) => <button key={video.id} type="button" onClick={() => openVideo(video)}
              aria-label={`Watch ${video.title}`}>
              <VideoThumbnail src={video.content_url} alt={`${video.title} first frame`} />
            </button>)}
          </div>
        </div> : selectedUploads.map((entry) => <p key={entry.gym}>{entry.gym} · {entry.count} video uploads · {entry.routes} recorded routes</p>)}
      </section>

      {data && <section className="calendar-photos" aria-label="Monthly climbing photos">
        <h3>Climbing photos <span>{photos.length}</span></h3>
        {photos.length === 0 ? <p>Add a photo when you log a climb.</p> : <div className="calendar-photo-grid">
          {photos.map((entry) => <a key={entry.id} href={photoUrl(entry.id)} target="_blank" rel="noreferrer">
            <img src={photoUrl(entry.id)} loading="lazy" alt={`Climb at ${entry.gym}${entry.route ? `, ${entry.route}` : ""} on ${entry.day}`} />
            <span>{entry.day.slice(5)} · {entry.route ?? entry.gym}</span>
          </a>)}
        </div>}
      </section>}
    </section>
  )
}
