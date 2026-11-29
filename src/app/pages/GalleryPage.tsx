import { SelectField, MediaImage } from "../shared"
import type { AppController } from "../useAppController"

type Props = AppController["pages"]["galleryScreen"]

export function GalleryPage({
  selectedGym,
  catalogRoutes,
  gradeFilter,
  setGradeFilter,
  wantedRoutes,
  openRoute,
  catalog,
  toggleWanted,
}: Props) {
  const gymRoutes = catalogRoutes.filter((route) => route.id !== "r2" && route.gym === selectedGym)
  const markedRoutes = gymRoutes.filter((route) => wantedRoutes.includes(route.id))
  const visibleRoutes = gymRoutes.filter((route) => gradeFilter === "All grades" || route.grade === gradeFilter)
  return (
    <main className="screen with-header route-gallery-page">
      <header className="route-gallery-intro">
        <h1>{selectedGym}</h1>
        <p>
          {gymRoutes.length} routes · Select a route to see the full wall
        </p>
        <div className="gallery-tools">
          <SelectField
            label="Grade"
            value={gradeFilter}
            onChange={setGradeFilter}
          >
            <option>All grades</option>
            {[...new Set(gymRoutes.map((route) => route.grade))]
              .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
              .map((grade) => (
                <option key={grade}>{grade}</option>
              ))}
          </SelectField>
        </div>
      </header>
      {markedRoutes.length > 0 && (
        <section className="marked-strip">
          <div className="section-heading">
            <h2>Marked routes</h2>
            <span>{markedRoutes.length}</span>
          </div>
          <div>
            {markedRoutes.map((route) => (
              <button type="button" key={route.id} onClick={() => openRoute(route)}>
                {route.name} →
              </button>
            ))}
          </div>
        </section>
      )}

      {catalog && gymRoutes.length === 0 && (
        <div className="empty-state">
          <strong>No routes yet</strong>
          <p>Choose another gym to browse its routes.</p>
        </div>
      )}
      {gymRoutes.length > 0 && visibleRoutes.length === 0 && (
        <div className="empty-state">
          <strong>No routes match this grade</strong>
          <button className="btn btn-outline" type="button" onClick={() => setGradeFilter("All grades")}>
            Show all grades
          </button>
        </div>
      )}
      <div className="card-list route-list">
        {visibleRoutes.map((route) => (
          <article className="route-card" key={route.id}>
            <button
              className="route-open"
              type="button"
              onClick={() => openRoute(route)}
            >
              <MediaImage routeId={route.id} wall />
              <span>
                <b>{route.name}</b>
                <span className="gallery-route-meta">
                  <span className="gallery-grade">{route.grade}</span>
                </span>
                {route.archived && route.showArchiveBadge !== false && (
                  <em>Archived route</em>
                )}
              </span>
            </button>
            <button
              className={`bookmark-button ${
                wantedRoutes.includes(route.id) ? "marked" : ""
              }`}
              type="button"
              aria-label={
                wantedRoutes.includes(route.id)
                  ? `Remove ${route.name} bookmark`
                  : `Bookmark ${route.name}`
              }
              aria-pressed={wantedRoutes.includes(route.id)}
              onClick={() => void toggleWanted(route.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6.5 3.5h11v17l-5.5-3.8-5.5 3.8z" />
              </svg>
            </button>
          </article>
        ))}
      </div>
    </main>
  )
}
