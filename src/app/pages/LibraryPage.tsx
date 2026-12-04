import type { ReactNode } from "react"
import { AttemptRecord, routes, AppButton, routeLabel, routeMedia, VideoThumbnail } from "../shared"
import type { AppController } from "../useAppController"

type Props = AppController["pages"]["libraryScreen"] & { computeContent?: ReactNode; pageIntro?: ReactNode }

export function LibraryPage({
  computeContent,
  pageIntro,
  libraryTab,
  setLibraryTab,
  catalogGyms,
  myVideos,
  catalogRoutes,
  setSelectedRoute,
  setSelectedGym,
  setActiveAttemptId,
  setHasAttempt,
  setWorkspaceEntry,
  setWorkspaceSource,
  go,
  savedVideos,
  openSavedSample,
  setManageMode,
}: Props) {
  return (
    <main className="screen with-header library-page">
      {pageIntro}
      <nav className="tabs library-tabs" aria-label="My Library collections">
        <button
          className={libraryTab === "attempts" ? "active" : ""}
          aria-pressed={libraryTab === "attempts"}
          type="button"
          onClick={() => setLibraryTab("attempts")}
        >
          My Attempts
        </button>
        <button
          className={libraryTab === "saved" ? "active" : ""}
          aria-pressed={libraryTab === "saved"}
          type="button"
          onClick={() => setLibraryTab("saved")}
        >
          Saved Beta
        </button>
        <button className={libraryTab === "skeletons" ? "active" : ""} aria-pressed={libraryTab === "skeletons"} type="button" onClick={() => setLibraryTab("skeletons")}>My Skeletons</button>
      </nav>
      {libraryTab === "skeletons" && computeContent}
      {libraryTab === "attempts" && (
        <section className="library-history gym-attempt-groups">
          {catalogGyms
            .filter((gym) =>
              [...myVideos.map((video) => video.route_id)].some(
                (routeId) =>
                  catalogRoutes.find((route) => route.id === routeId)?.gym ===
                  gym.name,
              ),
            )
            .map((gym) => {
              const gymRoutes = catalogRoutes.filter(
                (route) =>
                  route.gym === gym.name &&
                  [...myVideos.map((video) => video.route_id)].includes(
                    route.id,
                  ),
              )
              const gymVideoCount = gymRoutes.reduce(
                (count, route) =>
                  count +
                  myVideos.filter((video) => video.route_id === route.id)
                    .length,
                0,
              )
              return (
                <details className="attempt-gym-group" key={gym.name}>
                  <summary>
                    <span>{gym.name}</span>
                    <small>
                      {gymVideoCount} {gymVideoCount === 1 ? "video" : "videos"}
                    </small>
                  </summary>
                  {gymRoutes.map((route) => {
                    const videos = myVideos.filter(
                      (video) => video.route_id === route.id,
                    )
                    const presets: AttemptRecord[] = []
                    return (
                      <details className="attempt-route-group" key={route.id}>
                        <summary>
                          <span>
                            {route.name} <small>{route.grade}</small>
                          </span>
                          <small>
                            {videos.length + presets.length}{" "}
                            {videos.length + presets.length === 1
                              ? "attempt"
                              : "attempts"}
                          </small>
                        </summary>
                        {presets.map((video) => (
                          <button
                            className="history-row"
                            type="button"
                            key={video.id}
                            onClick={() => {
                              setSelectedRoute(route)
                              setSelectedGym(route.gym)
                              setActiveAttemptId(video.id)
                              setHasAttempt(true)
                              setWorkspaceEntry("attempt")
                              setWorkspaceSource(
                                video.title ?? `Attempt ${video.id.slice(1)}`,
                              )
                              go("workspace")
                            }}
                          >
                            <span className="history-thumbnail">
                              <VideoThumbnail
                                src={routeMedia(route.id).video}
                                alt={`${video.title ?? "Sample attempt"} first frame`}
                              />
                              <span>{video.duration}</span>
                            </span>
                            <span className="history-entry-info">
                              <strong>
                                {video.title ?? `Attempt ${video.id.slice(1)}`}
                              </strong>
                              <span className="history-date">{video.date}</span>
                              <span className="history-status">
                                Sample · {video.status}
                              </span>
                            </span>
                            <span
                              className="history-entry-arrow"
                              aria-hidden="true"
                            >
                              ›
                            </span>
                          </button>
                        ))}
                        {videos.map((video) => {
                          const openAttempt = (editVisibility = false) => {
                              setSelectedRoute(route)
                              setSelectedGym(route.gym)
                              setActiveAttemptId(video.id)
                              setHasAttempt(true)
                              setWorkspaceEntry("attempt")
                              setWorkspaceSource(video.title)
                              setManageMode(editVisibility ? "edit" : null)
                              go("workspace")
                          }
                          return (
                          <div className="history-video-entry" key={video.id}>
                            <button
                              className="history-row"
                              type="button"
                              onClick={() => openAttempt()}
                            >
                              <span className="history-thumbnail">
                                <VideoThumbnail
                                  src={video.content_url}
                                  alt={`${video.title} first frame`}
                                />
                                <span className={`attempt-visibility-badge is-${video.visibility}`}>
                                  {video.visibility === "public" ? "Public" : "Private"}
                                </span>
                                <span className="history-duration">
                                {Math.floor(video.duration_seconds / 60)}:
                                {String(
                                  Math.floor(video.duration_seconds % 60),
                                ).padStart(2, "0")}
                              </span>
                              </span>
                              <span className="history-entry-info">
                                <strong>{video.title}</strong>
                                <span className="history-date">
                                  {new Date(
                                    video.created_at,
                                  ).toLocaleDateString()}
                                </span>
                                <span className="history-status">
                                  {video.visibility === "public"
                                    ? "Visible in Community"
                                    : "Only visible to you"}
                                  {video.description
                                    ? ` · ${video.description}`
                                    : ""}
                                </span>
                              </span>
                              <span
                                className="history-entry-arrow"
                                aria-hidden="true"
                              >
                                ›
                              </span>
                            </button>
                            <button
                              type="button"
                              className="history-visibility-action"
                              aria-label={`Change visibility for ${video.title}`}
                              onClick={() => openAttempt(true)}
                            >
                              Change visibility
                            </button>
                          </div>
                          )
                        })}
                      </details>
                    )
                  })}
                </details>
              )
            })}
          {myVideos.length === 0 && (
            <div className="library-empty">
              <strong>No attempts yet</strong>
              <p>Upload a video from a route to see it here.</p>
            </div>
          )}
        </section>
      )}
      {libraryTab === "saved" && (
        <div className="library-list">
          {savedVideos.map((video) => (
            <button
              type="button"
              key={video.id}
              onClick={() => {
                if (video.is_preset_sample) {
                  openSavedSample(video)
                  return
                }
                const route = catalogRoutes.find((entry) => entry.id === video.route_id) ??
                  routes.find((entry) => entry.id === video.route_id)
                if (!route) return
                setSelectedRoute(route)
                setSelectedGym(route.gym)
                setActiveAttemptId(video.id)
                setHasAttempt(true)
                setWorkspaceEntry("attempt")
                setWorkspaceSource(video.title)
                go("workspace")
              }}
            >
              <VideoThumbnail src={video.content_url} alt={`${video.title} first frame`} />
              <span>
                <b>{routeLabel(video.title)}</b>
                <small>{video.display_name || video.username || "Community member"}{video.is_preset_sample && " · Sample"}</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
          {savedVideos.length === 0 && (
            <div className="library-empty">
              <span className="library-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
                </svg>
              </span>
              <strong>Keep a beta for later</strong>
              <p>Save a community video to revisit it here.</p>
              <AppButton variant="outline" onClick={() => go("community")}>Browse community</AppButton>
            </div>
          )}
        </div>
      )}
    </main>
  )
}
