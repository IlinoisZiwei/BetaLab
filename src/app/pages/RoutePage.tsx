import { lazy, Suspense, useCallback, useState } from "react"
import { RouteBookmark } from "../../features/catalog/RouteBookmark"
import { photoRoute } from "../../data/routePhotos"
import { playgroundLevel } from "../../features/playground/levels"
import "../../features/playground/entry.css"

import { AppButton, MediaImage, VideoThumbnail } from "../shared"
import type { AppController } from "../useAppController"

type Props = AppController["pages"]["routeScreen"]
const ClimbPlayground = lazy(() => import("../../features/playground/ClimbPlayground"))

export function RoutePage({
  selectedGym,
  selectedRoute,
  openWorkspace,
  routeAttempts,
  wanted,
  toggleWanted,
  activeChallenge,
  challengeBusy,
  challengeError,
  completeChallenge,
}: Props) {
  const [playing, setPlaying] = useState(false)
  const closePlayground = useCallback(() => setPlaying(false), [])
  const level = playgroundLevel(selectedRoute.id)
  return (
    <main className="screen with-header route-detail-page">
      <div className="route-detail-heading">
        <h1>{selectedGym}</h1>
        <span>{selectedRoute.grade}</span>
      </div>
      {selectedRoute.archived && (
        <p className="archive-label">Archived — available for past attempts</p>
      )}
      <h2 className="route-photo-title">{selectedRoute.name}</h2>
      <MediaImage routeId={selectedRoute.id} wall className="route-image" />
      {photoRoute(selectedRoute.id)?.reviewNote && (
        <p className="route-photo-note">
          Highlighted holds are awaiting route confirmation.
        </p>
      )}
      {activeChallenge && (
        <section className="climb-challenge route-challenge" aria-label="Active challenge">
          <div className="challenge-header">
            <div>
              <h2>Active challenge</h2>
              <p>Finished this route? Log it to unlock the next challenge.</p>
            </div>
            <span className="challenge-emblem" aria-hidden="true">⚡</span>
          </div>
          <AppButton className="challenge-cta" disabled={challengeBusy}
            onClick={() => void completeChallenge(activeChallenge.id)}>
            {challengeBusy ? "Saving…" : "Complete challenge"}
            <span aria-hidden="true">✓</span>
          </AppButton>
          {challengeError && <p role="alert">{challengeError}</p>}
        </section>
      )}
      <div className="route-detail-actions">
        <AppButton onClick={() => openWorkspace(selectedRoute.name, "community")}>
          Watch Community Beta
        </AppButton>
        <RouteBookmark
          inDetail
          name={selectedRoute.name}
          marked={wanted}
          onToggle={() => void toggleWanted(selectedRoute.id)}
        />
      </div>
      {level && <>
        <button className="route-playground-entry" type="button" onClick={() => setPlaying(true)}>
          <span aria-hidden="true">↗</span>
          <span><strong>Try this climb</strong><small>Move the climber. Find your own way up.</small></span>
          <span aria-hidden="true">→</span>
        </button>
        {playing && <Suspense fallback={<p role="status">Opening playground…</p>}><ClimbPlayground key={level.routeId} level={level} gym={selectedGym} name={selectedRoute.name} grade={selectedRoute.grade} onClose={closePlayground} /></Suspense>}
      </>}
      <button
        className="add-attempt-card"
        type="button"
        onClick={() =>
          openWorkspace(`New attempt — ${selectedRoute.name}`, "upload")
        }
      >
        <span className="add-video-symbol" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <strong>
          {routeAttempts.length ? "Add another video" : "Add my video"}
          {routeAttempts.length > 0 && <small className="route-uploaded-label">
            {routeAttempts.length} {routeAttempts.length === 1 ? "video" : "videos"} uploaded
          </small>}
        </strong>
      </button>
      <div className="section-heading previous-attempts-heading">
        <h2>Previous attempts</h2>
        <span>{routeAttempts.length}</span>
      </div>
      <div className="attempt-history">
        {routeAttempts.map((attempt) => (
          <button
            type="button"
            key={attempt.id}
            onClick={() =>
              openWorkspace(
                `${attempt.date} · ${selectedRoute.name}`,
                "attempt",
                attempt.id,
              )
            }
          >
            <span className="attempt-cover">
              <VideoThumbnail
                src={attempt.sourceUrl}
                alt={`${attempt.title} first frame`}
              />
              <span className="attempt-play" aria-hidden="true">
                <svg viewBox="0 0 16 16">
                  <path d="m5 3 7 5-7 5Z" />
                </svg>
              </span>
            </span>
            <span>
              <b>{attempt.title}</b>
              <small>
                {attempt.date} · {attempt.duration}
              </small>
              <small>{attempt.status}</small>
            </span>
          </button>
        ))}
        {routeAttempts.length === 0 && (
          <div className="empty-state">
            <strong>No attempts yet</strong>
            <p>Add a video when you are ready.</p>
          </div>
        )}
      </div>
    </main>
  )
}
