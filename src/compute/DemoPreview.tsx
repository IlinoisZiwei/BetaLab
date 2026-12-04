import { useEffect, useState } from 'react'
import { api } from '../api'

export type PreparedDemo = {
  video_id: string; route_id: string; title: string; video_url: string; target_height_cm: number;
  live_generation_enabled?: boolean;
  target_arm_span_cm: number | null; limitations: string[]; frame_count: number; fps: number;
}

export function PreparedDemoPlayer({ demo }: { demo: PreparedDemo }) {
  return (
    <section className="prepared-demo-player" aria-label="Prepared skeleton demonstration">
      <h4 className="sr-only">{demo.title}</h4>
      <video controls playsInline preload="metadata" aria-label="Prepared skeleton video" src={demo.video_url} />
      <p>Pre-generated demonstration using example measurements.</p>
    </section>
  )
}

type DemoListProps = {
  refresh: number
  opened: PreparedDemo | null
  onToggle: (demo: PreparedDemo | null) => void
  onSave: (demo: PreparedDemo) => void
  routeName: (id: string) => string | undefined
  openRoute: (id: string) => void
  busy: boolean
}

export function SavedDemos({ refresh, opened, onToggle, onSave, routeName, openRoute, busy }: DemoListProps) {
  const [items, setItems] = useState<PreparedDemo[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setLoaded(false)
    api<{ items: PreparedDemo[] }>('/demo-previews/saved', { signal: controller.signal })
      .then(value => {
        if (controller.signal.aborted) return
        setItems(value.items)
        setError('')
        setLoaded(true)
      })
      .catch(e => {
        if (controller.signal.aborted) return
        setError((e as Error).message)
      })
    return () => controller.abort()
  }, [refresh])

  const demos = opened && !items.some(item => item.video_id === opened.video_id)
    ? [opened, ...items]
    : items
  if (error && !demos.length) return <p role="alert">{error}</p>
  if (!demos.length) return null

  return (
    <section className="skeleton-demos" aria-label="Saved demonstrations">
      <h3>Prepared skeletons</h3>
      {demos.map(demo => {
        const expanded = demo.video_id === opened?.video_id
        const saved = items.some(item => item.video_id === demo.video_id)
        const route = routeName(demo.route_id)
        return (
          <article className="skeleton-entry" key={demo.video_id}>
            <button
              type="button"
              className="compute-row skeleton-row"
              aria-expanded={expanded}
              aria-label={`${demo.title} · Pre-generated`}
              aria-controls={`skeleton-demo-${demo.video_id}`}
              onClick={() => onToggle(expanded ? null : demo)}
            >
              <span><strong>{demo.title}</strong><small>{[route, 'Pre-generated'].filter(Boolean).join(' · ')}</small></span>
              <span aria-hidden="true">{expanded ? '−' : '+'}</span>
            </button>
            <div className="skeleton-detail" id={`skeleton-demo-${demo.video_id}`} hidden={!expanded}>
              {expanded && <>
                <PreparedDemoPlayer demo={demo} />
                <div className="skeleton-actions">
                  {route && <button className="btn btn-outline" type="button" onClick={() => openRoute(demo.route_id)}>View route</button>}
                  {loaded && !saved && <button className="btn btn-solid" type="button" disabled={busy} onClick={() => onSave(demo)}>Save skeleton</button>}
                </div>
              </>}
            </div>
          </article>
        )
      })}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
