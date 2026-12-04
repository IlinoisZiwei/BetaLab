import { useRef, useState } from "react"
import type { VideoOrder } from "../../features/community/videoOrder"
import { routes, VideoThumbnail } from "../shared"
import type { AppController } from "../useAppController"

type Props = AppController["pages"]["communityScreen"]

const sortOptions: { value: VideoOrder; label: string }[] = [
  { value: "latest", label: "Newest" },
  { value: "profile", label: "Closest to my profile" },
  { value: "likes", label: "Most liked" },
]

function FilterGroup<T extends string>({ label, choices, value, onChange }: {
  label: string
  choices: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="feed-filter-group">
      <legend>{label}</legend>
      <div className="feed-filter-chips">
        {choices.map(choice => (
          <label className="feed-filter-chip" key={choice.value} onPointerDown={(event) => event.stopPropagation()}>
            <input
              className="sr-only"
              type="radio"
              name={`community-${label}`}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function CommunityPage({
  communitySearch,
  setCommunitySearch,
  communityOrder,
  setCommunityOrder,
  canSortByProfile,
  communityAudience,
  setCommunityAudience,
  communityGymFilter,
  setCommunityGymFilter,
  catalogGyms,
  communityGradeFilter,
  setCommunityGradeFilter,
  catalogRoutes,
  communityResults,
  openFeedVideo,
  communityVideos,
  publicHasMore,
  publicLoading,
  publicError,
  loadMorePublic,
  retryPublic,
}: Props) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filterButton = useRef<HTMLButtonElement>(null)
  const activeCount = Number(communityOrder !== "latest") +
    Number(communityGymFilter !== "All gyms") + Number(communityGradeFilter !== "All grades")
  const grades = [...new Set(catalogRoutes.map(route => route.grade))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  function closeFilters() {
    setFiltersOpen(false)
    filterButton.current?.focus()
  }

  return (
    <main className="screen with-header community-feed">
      <header className="community-feed-intro">
        <h1>Community</h1>
        <p>Climbing videos shared by the community.</p>
      </header>
      <nav className="community-audience-tabs" aria-label="Community video feed">
        <button
          type="button"
          className={communityAudience === "all" ? "is-active" : ""}
          aria-pressed={communityAudience === "all"}
          onClick={() => setCommunityAudience("all")}
        >
          All
        </button>
        <button
          type="button"
          className={communityAudience === "following" ? "is-active" : ""}
          aria-pressed={communityAudience === "following"}
          onClick={() => setCommunityAudience("following")}
        >
          Following
        </button>
      </nav>
      <div className="feed-search-tools" onKeyDown={(event) => {
        if (event.key === "Escape" && filtersOpen) {
          event.preventDefault()
          closeFilters()
        }
      }}>
        <div className="feed-search-row">
          <div className="community-search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m16 16 4.5 4.5" />
            </svg>
            <input
              aria-label="Search community videos"
              value={communitySearch}
              onChange={(event) => setCommunitySearch(event.target.value)}
              placeholder="Search videos, climbers, routes"
            />
            {communitySearch && (
              <button type="button" aria-label="Clear search" onClick={() => setCommunitySearch("")}>×</button>
            )}
          </div>
          <button
            className="feed-filter-trigger"
            type="button"
            ref={filterButton}
            aria-label={activeCount ? `Sort and filter, ${activeCount} active` : "Sort and filter"}
            aria-controls="community-feed-filter-panel"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(open => !open)}
          >
            <span className="feed-filter-icon" aria-hidden="true"><i /><i /><i /></span>
            {activeCount > 0 && <span className="feed-filter-count" aria-hidden="true">{activeCount}</span>}
          </button>
        </div>
        <section className="feed-filter-panel" id="community-feed-filter-panel" aria-label="Community filters" hidden={!filtersOpen}>
          <FilterGroup label="Sort by" choices={sortOptions} value={communityOrder} onChange={setCommunityOrder} />
          <FilterGroup label="Gym" value={communityGymFilter} onChange={setCommunityGymFilter}
            choices={["All gyms", ...catalogGyms.map(gym => gym.name)].map(name => ({ value: name, label: name }))} />
          <FilterGroup label="Grade" value={communityGradeFilter} onChange={setCommunityGradeFilter}
            choices={["All grades", ...grades].map(grade => ({ value: grade, label: grade }))} />
          <div className="feed-filter-actions">
            <button className="btn btn-text" type="button" disabled={!activeCount} onClick={() => {
              setCommunityOrder("latest")
              setCommunityGymFilter("All gyms")
              setCommunityGradeFilter("All grades")
            }}>Reset</button>
            <button className="btn btn-solid" type="button" onClick={closeFilters}>Done</button>
          </div>
        </section>
      </div>
      {communityOrder === "profile" && !canSortByProfile && (
        <p className="community-feed-status">Add your height and arm span in Edit profile to sort by similarity. Showing newest first.</p>
      )}
      <div className="community-feed-list">
        {communityResults.map((video) => {
          const route =
            catalogRoutes.find((item) => item.id === video.route_id) ??
            routes.find((item) => item.id === video.route_id)
          const author = video.display_name || video.username || "Community member"
          return (
            <article className="community-feed-entry" key={video.id}>
            <button
              type="button"
              className="community-feed-card"
              onClick={() => openFeedVideo(video.id)}
            >
              <span className="community-feed-thumbnail">
                <VideoThumbnail
                  src={video.content_url}
                  alt={`${video.title} video first frame`}
                />
                <span className="community-feed-play" aria-hidden="true">
                  ▶
                </span>
              </span>
              <span className="community-feed-card-body">
                <strong>{video.title}</strong>
                <span className="community-feed-meta">
                  {route ? `${route.gym} · ${route.name} · ${route.grade}` : author}
                </span>
              </span>
            </button>
            <footer className="community-feed-author-row">
              <span className="community-feed-author-name">{author}</span>
              <span className="community-feed-badge">Public</span>
              {(video.is_preset_sample || video.is_preset_beta) && (
                <span className="community-feed-badge is-preset">Preset</span>
              )}
            </footer>
            </article>
          )
        })}
        {publicLoading && communityResults.length === 0 && (
          <p className="community-feed-status" role="status">Loading community videos…</p>
        )}
        {publicError && (
          <div className="community-feed-error" role="alert">
            <p>{publicError}</p>
            <button type="button" className="btn btn-outline" onClick={() => void retryPublic()}>Try again</button>
          </div>
        )}
        {publicHasMore && !publicError && (
          <button type="button" className="btn btn-outline community-load-more" disabled={publicLoading} onClick={() => void loadMorePublic()}>
            {publicLoading ? "Loading…" : "Load more videos"}
          </button>
        )}
        {communityResults.length === 0 && !publicLoading && (
          <div className="community-feed-empty">
            <strong>
              {communityAudience === "following"
                ? "No videos from people you follow yet"
                : communityVideos.length
                ? "No videos match these filters"
                : "No public videos yet"}
            </strong>
            <p>
              {communityAudience === "following"
                ? "Follow a climber to see their public videos here."
                : communityVideos.length
                ? "Try a different search or filter."
                : "Videos shared publicly will appear here."}
            </p>
          </div>
        )}
      </div>
    </main>
  )
}
