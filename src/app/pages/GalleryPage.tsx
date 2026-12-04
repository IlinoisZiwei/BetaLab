import { playgroundLevel } from "../../features/playground/levels"
import { ChallengeCard } from "../../features/challenges/ChallengeCard"
import { photoRoute } from "../../data/routePhotos"
import { RouteBookmark } from "../../features/catalog/RouteBookmark"
import { SelectField, MediaImage, mediaPath } from "../shared"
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
  bookmarkedOnly,
  setBookmarkedOnly,
  uploadedRouteIds,
  galleryView,
  setGalleryView,
  wall,
  setWall,
  challenge,
  openChallengeRoute,
}: Props) {
  const gymRoutes = catalogRoutes.filter((route) => route.id !== "r2" && route.gym === selectedGym)
  const markedRoutes = gymRoutes.filter((route) => wantedRoutes.includes(route.id))
  const activeGym = catalog?.gyms.find((gym) => gym.name === selectedGym)
  const wallKey = (routeId: string) => photoRoute(routeId)?.sourcePhoto ?? "other"
  const wallRoutes = new Map<string, typeof gymRoutes>()
  for (const route of gymRoutes) {
    const key = wallKey(route.id)
    wallRoutes.set(key, [...(wallRoutes.get(key) ?? []), route])
  }
  const walls = [...wallRoutes.entries()].sort(([a], [b]) => a.localeCompare(b))
  const wallLabel = (key: string) => {
    if (key === "other") return "Other routes"
    if (key === "IMG_7771") return "Spray wall"
    return `Wall ${key.slice(4)}`
  }
  const hasWallGuide = walls.some(([key]) => key !== "other")
  const wallGuide = galleryView === "walls" && hasWallGuide
  const visibleRoutes = gymRoutes.filter((route) =>
    (gradeFilter === "All grades" || route.grade === gradeFilter) &&
    (!bookmarkedOnly || wantedRoutes.includes(route.id)),
  )
  const wallSelection = wallGuide && wall ? visibleRoutes.filter((route) => wallKey(route.id) === wall) : visibleRoutes
  return (
    <main className="screen with-header route-gallery-page">
      <header className="route-gallery-intro">
        <h1>{selectedGym}</h1>
        <p>
          {gymRoutes.length} routes{hasWallGuide && ` · ${walls.filter(([key]) => key !== "other").length} wall photos`}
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
          <SelectField label="Bookmarks" value={bookmarkedOnly ? "Marked routes" : "All routes"}
            onChange={(value) => setBookmarkedOnly(value === "Marked routes")}>
            <option>All routes</option>
            <option value="Marked routes">Marked routes ({markedRoutes.length})</option>
          </SelectField>
        </div>
      </header>

      {activeGym && gymRoutes.length > 0 && <ChallengeCard
        key={activeGym.id}
        challenge={challenge}
        gymId={activeGym.id}
        grade={gradeFilter === "All grades" ? null : gradeFilter}
        openRoute={openChallengeRoute}
      />}

      {hasWallGuide && (
        <nav className="gallery-view" aria-label="Browse routes">
          <button type="button" aria-pressed={wallGuide} onClick={() => {
            setGalleryView("walls")
            setWall(null)
          }}>Wall guide</button>
          <button type="button" aria-pressed={!wallGuide} onClick={() => setGalleryView("routes")}>All routes</button>
        </nav>
      )}
      {wallGuide && !wall && (
        <div className="wall-guide-grid">
          {walls.map(([key, routes]) => {
            const count = visibleRoutes.filter((route) => wallKey(route.id) === key).length
            if (count === 0) return null
            return <button type="button" className="wall-guide-card" key={key} onClick={() => setWall(key)}>
              {key !== "other" && (selectedGym === "Gym B"
                ? <img src={mediaPath(`gym-b/walls/${key}.jpg`)} alt="" loading="lazy" />
                : <MediaImage routeId={routes[0].id} wall />)}
              <span><strong>{wallLabel(key)}</strong><small>{count} {count === 1 ? "route" : "routes"}</small></span>
            </button>
          })}
        </div>
      )}
      {wallGuide && wall && (
        <div className="wall-guide-heading">
          <button type="button" onClick={() => setWall(null)}>‹ Walls</button>
          <h2>{wallLabel(wall)}</h2>
        </div>
      )}
      {catalog && gymRoutes.length === 0 && (
        <div className="empty-state">
          <strong>No routes yet</strong>
          <p>Choose another gym to browse its routes.</p>
        </div>
      )}
      {gymRoutes.length > 0 && wallSelection.length === 0 && (
        <div className="empty-state">
          <strong>{bookmarkedOnly && !markedRoutes.length ? "No bookmarked routes here" : "No routes match these filters"}</strong>
          <button className="btn btn-outline" type="button" onClick={() => {
            setGradeFilter("All grades")
            setBookmarkedOnly(false)
            setWall(null)
          }}>
            Show all routes
          </button>
        </div>
      )}
      {(!wallGuide || wall) && <div className="card-list route-list">
        {wallSelection.map((route) => (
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
                  {playgroundLevel(route.id) && <span className="gallery-play-badge">Playground</span>}
                  {uploadedRouteIds.has(route.id) && <span className="route-uploaded-label">Video uploaded</span>}
                </span>
                {route.archived && route.showArchiveBadge !== false && (
                  <em>Archived route</em>
                )}
              </span>
            </button>
            <RouteBookmark
              name={route.name}
              marked={wantedRoutes.includes(route.id)}
              onToggle={() => void toggleWanted(route.id)}
            />
          </article>
        ))}
      </div>}
    </main>
  )
}
