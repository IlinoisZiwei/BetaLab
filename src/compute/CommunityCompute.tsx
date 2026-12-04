import { PreparedDemoPlayer, SavedDemos, type PreparedDemo } from './DemoPreview'
import { TaskProgress } from './TaskProgress'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, type Session } from '../api'
import { ResultInsights } from './ResultInsights'
import type { Body, Task, Note } from './results'
export type { Task } from './results'
import './community.css'

type Source = { source_analysis_id: string; source_analysis_version: string; is_mock: boolean;
  original_body?: Body; baseline_status: string; quality: { warnings: string[] } }
export type ComputeVideo = { id: string; title: string; display_name?: string; username?: string;
  is_preset_sample?: boolean; is_preset_beta?: boolean }
type Props = { session: Session; source: ComputeVideo | null; closeSource: () => void; library: boolean; openLibrary: () => void; hideBell?: boolean; renderLibrary?: (content: ReactNode) => ReactNode;
  routeName: (id: string) => string | undefined; openRoute: (id: string) => void }
const stateLabel: Record<string, string> = { queued: 'Queued', running: 'Generating', succeeded: 'Completed', failed: 'Failed' }
const taskLabel = (kind?: string) => kind === 'generate' ? 'Personal skeleton' : kind === 'analyze' ? 'Video analysis' : 'Task'
const dimensions = (body?: Body) => body ? `${body.height_cm} cm height · ${body.arm_span_cm} cm arm span (${body.provenance === 'estimated' ? 'estimated' : 'provided'})` : 'Measurements unavailable'

// Mounted once per signed-in user. Tasks live on the server, independently of pages.
export function CommunityCompute({ session, source, closeSource, library, openLibrary, hideBell, renderLibrary = content => content, routeName, openRoute }: Props) {
  const [demo, setDemo] = useState<PreparedDemo | null>(null)
  const [openedDemo, setOpenedDemo] = useState<PreparedDemo | null>(null)
  const [demoRefresh, setDemoRefresh] = useState(0)
  const [tasks, setTasks] = useState<Task[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [unread, setUnread] = useState(0)
  const [taskCursor, setTaskCursor] = useState<string | null>(null)
  const [noteCursor, setNoteCursor] = useState<string | null>(null)
  const [selected, setSelected] = useState<Task | null>(null)
  const [showNotes, setShowNotes] = useState(false)
  const [notesLoading, setNotesLoading] = useState(true)
  const [notesError, setNotesError] = useState('')
  const [pollVersion, setPollVersion] = useState(0)
  const [reference, setReference] = useState<Source | null>(null)
  const [sourceError, setSourceError] = useState('')
  const [error, setError] = useState('')
  const [height, setHeight] = useState('')
  const [span, setSpan] = useState('')
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)
  const actionLock = useRef(false)
  const submission = useRef({ fingerprint: '', key: '' })
  const selectedId = useRef<string | null>(null)
  const loadedPages = useRef({ tasks: 1, notifications: 1 })
  selectedId.current = selected?.id ?? null

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        async function pages<T>(kind: 'tasks' | 'notifications') {
          const items: T[] = []; let cursor: string | null = null; let unread_count = 0
          for (let i = 0; i < loadedPages.current[kind]; i++) {
            const page: { items: T[]; next_cursor: string | null; unread_count?: number } = await api('/' + kind + '?limit=20' + (cursor ? '&cursor=' + cursor : ''), { signal: controller.signal })
            items.push(...page.items); cursor = page.next_cursor; unread_count = page.unread_count ?? 0
            if (!cursor) break
          }
          return { items, next_cursor: cursor, unread_count }
        }
        const [jobs, notifications] = await Promise.allSettled([pages<Task>('tasks'), pages<Note>('notifications')])
        if (controller.signal.aborted) return
        if (jobs.status === 'fulfilled') {
          setTasks(jobs.value.items)
          setTaskCursor(jobs.value.next_cursor)
        } else setError((jobs.reason as Error).message)
        setNotesLoading(false)
        if (notifications.status === 'fulfilled') {
          setNotes(notifications.value.items)
          setNoteCursor(notifications.value.next_cursor)
          setUnread(notifications.value.unread_count)
          setNotesError('')
        } else setNotesError((notifications.reason as Error).message)
        if (selectedId.current) {
          const id = selectedId.current
          try {
            const task = await api<Task>('/tasks/' + id, { signal: controller.signal })
            if (!controller.signal.aborted && selectedId.current === id) setSelected(task)
          } catch (e) {
            if (!controller.signal.aborted && selectedId.current === id) { setSelected(null); setError((e as Error).message) }
          }
        }
      } catch (e) { if (!controller.signal.aborted) setError((e as Error).message) }
      if (!controller.signal.aborted) timer = setTimeout(poll, document.hidden ? 15000 : 5000)
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [session.user.id, pollVersion])

  useEffect(() => {
    setReference(null); setDemo(null); setSourceError('')
    setHeight(session.user.height_cm?.toString() ?? ''); setSpan(session.user.arm_span_cm?.toString() ?? '')
    if (!source) return
    if (source.is_preset_sample || source.is_preset_beta) {
      setSourceError('This is a browsing sample. It has no linked source analysis for personal generation.'); return
    }
    const controller = new AbortController()
    api<PreparedDemo>('/demo-previews/' + source.id, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setDemo(value)
    }).catch(() => { /* Ordinary videos use the scientific source-analysis flow below. */ })
    api<Source>('/tasks/source-analysis/' + source.id, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setReference(value)
    }).catch(e => { if (!controller.signal.aborted) setSourceError((e as Error).message + '. The uploader needs a supported source analysis before you can generate.') })
    return () => controller.abort()
  }, [source?.id, session.user.id])

  async function action(work: () => Promise<void>) {
    if (actionLock.current) return
    actionLock.current = true; setBusy(true); setError('')
    try { await work() } catch (e) { if (alive.current) setError((e as Error).message) }
    finally { actionLock.current = false; if (alive.current) setBusy(false) }
  }
  async function submit(path: string, body: unknown) {
    const fingerprint = JSON.stringify({ path, body })
    if (submission.current.fingerprint !== fingerprint) submission.current = { fingerprint, key: crypto.randomUUID() }
    // Keep the key after a lost response, so retrying does not queue duplicate work.
    const task = await api<Task>(path, { method: 'POST', body, csrf: session.csrf_token, headers: { 'Idempotency-Key': submission.current.key } })
    // Once acknowledged, a later deliberate Generate starts a new calculation.
    submission.current = { fingerprint: '', key: '' }
    return task
  }
  async function generate() {
    if (!source || !reference) return
    const task = await submit('/tasks/generate', { kind: 'generate', video_id: source.id,
      source_analysis_id: reference.source_analysis_id, source_analysis_version: reference.source_analysis_version,
      target_body: { height_cm: Number(height), arm_span_cm: Number(span), provenance: 'user_input' }, compare_techniques: false })
    if (!alive.current) return
    setTasks(old => [task, ...old.filter(t => t.id !== task.id)]); setOpenedDemo(null); setSelected(task); closeSource(); openLibrary()
  }
  async function openTask(id: string) {
    setOpenedDemo(null)
    setSelected(null)
    const task = await api<Task>('/tasks/' + id)
    if (alive.current) { setSelected(task); openLibrary() }
  }
  async function saveDemo(item: PreparedDemo) {
    await api('/demo-previews/' + item.video_id + '/save', { method: 'POST', csrf: session.csrf_token })
    if (alive.current) setDemoRefresh(version => version + 1)
  }

  function openDemo(item: PreparedDemo) {
    setSelected(null)
    setOpenedDemo(item)
    closeSource()
    openLibrary()
  }

  async function more(kind: 'tasks' | 'notifications') {
    const cursor = kind === 'tasks' ? taskCursor : noteCursor
    if (!cursor) return
    if (kind === 'tasks') {
      const page = await api<{ items: Task[]; next_cursor: string | null }>('/tasks?limit=20&cursor=' + cursor)
      if (alive.current) { loadedPages.current.tasks++; setTasks(old => [...old, ...page.items.filter(t => !old.some(o => o.id === t.id))]); setTaskCursor(page.next_cursor) }
    } else {
      const page = await api<{ items: Note[]; next_cursor: string | null }>('/notifications?limit=20&cursor=' + cursor)
      if (alive.current) { loadedPages.current.notifications++; setNotes(old => [...old, ...page.items.filter(n => !old.some(o => o.id === n.id))]); setNoteCursor(page.next_cursor) }
    }
  }
  const visibleTasks = selected && !tasks.some(task => task.id === selected.id) ? [selected, ...tasks] : tasks
  useEffect(() => {
    const entryId = selected?.id ? `skeleton-task-${selected.id}` :
      openedDemo?.video_id ? `skeleton-demo-${openedDemo.video_id}` : null
    if (!library || !entryId) return
    const frame = requestAnimationFrame(() => document.getElementById(entryId)?.parentElement?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [library, selected?.id, openedDemo?.video_id])

  const validBody = Number(height) >= 100 && Number(height) <= 230 && Number(span) >= 80 && Number(span) <= 260
  return <>
    {!hideBell && <button className="notification-bell" aria-label={`Notifications, ${unread} unread`} onClick={() => setShowNotes(true)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{unread > 0 && <span>{unread}</span>}</button>}

    {library && renderLibrary(<>

    {error && <p className="compute-error" role="alert">{error} <button onClick={() => setError('')}>Dismiss</button></p>}
    <section id="library-skeletons" className="compute-library" aria-label="My skeletons">
      <SavedDemos
        refresh={demoRefresh}
        opened={openedDemo}
        busy={busy}
        routeName={routeName}
        openRoute={openRoute}
        onToggle={(item) => { setSelected(null); setOpenedDemo(item) }}
        onSave={(item) => void action(() => saveDemo(item))}
      />
      <h3>Your results</h3>
      {!visibleTasks.length && <p>Generate a skeleton from a beta video to see it here.</p>}
      {visibleTasks.map(task => {
        const current = selected?.id === task.id ? selected : null
        const route = task.route_id ? routeName(task.route_id) : undefined
        return <article className="skeleton-entry" key={task.id}>
          <button
            type="button"
            className="compute-row skeleton-row"
            disabled={busy}
            aria-expanded={!!current}
            aria-controls={`skeleton-task-${task.id}`}
            onClick={() => current ? setSelected(null) : void action(() => openTask(task.id))}
          >
            <span>
              <strong>{task.source_title || taskLabel(task.kind)}</strong>
              <small>{[taskLabel(task.kind), route, new Date(task.created_at).toLocaleDateString()].filter(Boolean).join(' · ')}</small>
            </span>
            <span className="skeleton-row-status" data-state={task.state}>{stateLabel[task.state]}</span>
            <span aria-hidden="true">{current ? '−' : '+'}</span>
          </button>
          <div className="skeleton-detail" id={`skeleton-task-${task.id}`} aria-label="Selected skeleton task" hidden={!current}>
            {current && <>
              <p data-testid="main-task-state">
                {current.state === 'running' && current.kind === 'analyze' ? 'Analyzing' : stateLabel[current.state]}
                {current.is_mock && ' · Mock task'}
              </p>
              {['queued', 'running'].includes(current.state) && <>
                <p>You can keep browsing. We’ll notify you when this finishes.</p>
                <TaskProgress task={current} />
              </>}
              {current.error && <p role="alert">{current.error.message}</p>}
              {current.state === 'failed' && current.error?.retryable && <button className="btn btn-outline" type="button" disabled={busy} onClick={() => void action(async () => {
                const retry = await submit('/tasks/' + current.id + '/retry', {})
                if (alive.current) {
                  setSelected(retry)
                  setTasks(old => [retry, ...old.filter(item => item.id !== retry.id)])
                }
              })}>{current.kind === 'analyze' ? 'Retry analysis' : 'Retry generation'}</button>}
              {route && <button className="btn btn-outline" type="button" onClick={() => openRoute(task.route_id!)}>View route</button>}
              {current.result?.target_body && <p>Target · {dimensions(current.result.target_body)}</p>}
              {current.result && <ResultInsights compact csrf={session.csrf_token} key={current.id} task={current} />}
            </>}
          </div>
        </article>
      })}
      {taskCursor && <button className="btn btn-outline" disabled={busy} onClick={() => void action(() => more('tasks'))}>Older tasks</button>}
    </section>
    </>)}
    {source && <div className="modal-backdrop"><section className="modal compute-modal" role="dialog" aria-modal="true" aria-label="Generate personal skeleton">
      <h2>Generate your skeleton</h2>{error && <p role="alert">{error}</p>}<p>{source.title} · {source.display_name || source.username || 'Original climber'}</p>
      {demo && <>
        <details><summary>View pre-generated example</summary><PreparedDemoPlayer demo={demo} /></details>
        <div className="skeleton-actions">
          <button className="btn btn-solid" type="button" disabled={busy} onClick={() => openDemo(demo)}>View in My Skeletons</button>
          <button className="btn btn-outline" type="button" disabled={busy} onClick={() => void action(async () => {
            await saveDemo(demo)
            if (alive.current) openDemo(demo)
          })}>Save demo to My Skeletons</button>
        </div>
      </>}
      {demo && !demo.live_generation_enabled ? <p>Live generation is unavailable on this server.</p> : sourceError ? <p role="status">{sourceError}</p> : !reference ? <p>Checking source analysis…</p> : <>
        <p>Original climber: {dimensions(reference.original_body)}</p>
        <p className="compute-warning">{reference.is_mock ? 'Mock analysis' : 'Diagnostic source'} · Baseline: {reference.baseline_status}. Your result will remain a diagnostic preview. Technique comparison is not enabled.</p>
        <label>Height (cm)<input type="number" min="100" max="230" value={height} onChange={e => setHeight(e.target.value)} /></label>
        <label>Arm span (cm)<input type="number" min="80" max="260" value={span} onChange={e => setSpan(e.target.value)} /></label>
        <p>Starts a new local calculation. This can take a long time; you can keep browsing. Saved privately to My Library. Access also depends on the original video's visibility.</p>
        <button className="btn btn-solid" disabled={busy || !validBody} onClick={() => void action(generate)}>{busy ? 'Submitting…' : 'Generate my skeleton'}</button>
      </>}
      <button className="btn btn-outline" disabled={busy} onClick={closeSource}>Close</button>
    </section></div>}
    {showNotes && <div className="modal-backdrop"><section className="modal compute-modal" role="dialog" aria-modal="true" aria-label="Task notifications"><h2>Notifications</h2>
      {notesLoading && <p role="status">Loading notifications…</p>}
      {notesError && <div role="alert">
        <p>Could not load notifications. {notesError}</p>
        <button type="button" onClick={() => {
          setNotesLoading(true)
          setNotesError('')
          setPollVersion(version => version + 1)
        }}>Retry</button>
      </div>}
      {error && <p role="alert">{error}</p>}
      {!notesLoading && !notesError && !notes.length && <p>No notifications yet.</p>}
      {notes.map(note => <button className="compute-row" disabled={busy} key={note.id} onClick={() => void action(async () => {
        await api('/notifications/' + note.id + '/read', { method: 'PATCH', csrf: session.csrf_token })
        if (!alive.current) return
        setNotes(old => old.map(n => n.id === note.id ? { ...n, read_at: new Date().toISOString() } : n))
        setUnread(n => Math.max(0, n - (note.read_at ? 0 : 1)))
        await openTask(note.task_id)
        if (alive.current) setShowNotes(false)
      })}>
        <strong>{taskLabel(note.task_kind ?? tasks.find(task => task.id === note.task_id)?.kind)} {note.event === 'task_succeeded' ? 'completed' : 'failed'}</strong>
        {note.video_title && <small>{note.video_title}</small>}
        <small>{note.read_at ? 'Read' : 'Unread'}{note.created_at && ` · ${new Date(note.created_at).toLocaleString()}`}{note.is_mock && ' · Mock'}</small>
      </button>)}
      {noteCursor && <button disabled={busy} onClick={() => void action(() => more('notifications'))}>Older notifications</button>}
      <button onClick={() => setShowNotes(false)}>Close</button>
    </section></div>}
  </>
}
