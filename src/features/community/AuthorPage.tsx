import { useEffect, useRef, useState } from "react"
import { ApiError, type Session, type UserVideo } from "../../api"
import { VideoThumbnail } from "../../components/Media"
import { socialApi, type PublicPage, type PublicProfile } from "./social"

type Props = {
  userId: string | null
  session: Session | null
  /** Ids the signed-in user follows (shared with the Community viewer's Follow button). */
  following: string[]
  toggleFollow: (userId: string) => Promise<void>
  /** Opens one of this author's public videos in the Community viewer. */
  openVideo: (video: UserVideo) => void
  openMyLibrary: () => void
  onExpired: () => void
}

const PAGE = 20

/**
 * N2.8: another climber's page, reached by tapping an author or swiping right
 * on their Community video. Public videos always show on a public account; the
 * other sections (about, climbing days, liked, saved, skeletons) come from
 * /api/users/{id}/page and appear only when the climber shares them. No
 * management actions, Want to Try or notifications, even on your own page.
 */
export function AuthorPage({ userId, session, following, toggleFollow, openVideo, openMyLibrary, onExpired }: Props) {
  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [extras, setExtras] = useState<PublicPage | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const request = useRef(0)

  const load = async (offset: number) => {
    if (!userId) return
    const run = ++request.current
    setLoading(true)
    setError("")
    try {
      const page = await socialApi.profile(userId, offset, PAGE)
      if (run !== request.current) return
      setProfile(current =>
        offset && current ? { ...page, videos: [...current.videos, ...page.videos.filter(v => !current.videos.some(c => c.id === v.id))] } : page)
    } catch (caught) {
      if (run !== request.current) return
      if (caught instanceof ApiError && caught.status === 401) { onExpired(); return }
      setError(caught instanceof ApiError && caught.status === 404 ? "This climber's page isn't available." : (caught as Error).message)
    } finally {
      if (run === request.current) setLoading(false)
    }
  }

  useEffect(() => {
    setProfile(null)
    setExtras(null)
    void load(0)
    if (!userId) return
    let live = true
    // The shared sections are extras: if they fail, the page still shows the videos.
    socialApi.page(userId).then(page => { if (live) setExtras(page) }).catch(() => undefined)
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, session?.user.id])

  if (!userId) return <main className="screen with-header author-page"><p className="comments-status">No climber selected.</p></main>
  if (!profile) {
    return (
      <main className="screen with-header author-page">
        {error
          ? <div className="comments-error" role="alert"><p>{error}</p><button type="button" className="comment-post" onClick={() => void load(0)}>Try again</button></div>
          : <p className="comments-status" role="status">Loading climber…</p>}
      </main>
    )
  }

  const name = profile.display_name || profile.username
  // Your own page previews the public view, so the owner-only sections stay in My Page.
  const shared = !profile.is_me && profile.account_visibility === 'public' ? extras : null
  const about = shared?.user
  const measurements = [
    about?.height_cm ? `Height ${about.height_cm} cm` : '',
    about?.arm_span_cm ? `Arm span ${about.arm_span_cm} cm` : '',
  ].filter(Boolean)
  const isFollowing = following.includes(profile.id)
  // The server count was read with the follow state at load time; keep it in step with toggles since.
  const followers = Math.max(0, profile.follower_count + (isFollowing === profile.following ? 0 : isFollowing ? 1 : -1))
  return (
    <main className="screen with-header author-page">
      <section className="author-hero" aria-label={`${name}'s profile`}>
        <span className="author-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
        <div className="author-identity">
          <h1>{name}</h1>
          <small>@{profile.username}</small>
        </div>
        <dl className="author-stats">
          <div><dt>Videos</dt><dd>{profile.public_video_count}</dd></div>
          <div><dt>Followers</dt><dd>{followers}</dd></div>
          <div><dt>Following</dt><dd>{profile.following_count}</dd></div>
        </dl>
        {profile.is_me ? (
          <div className="author-self-note">
            <p>This is how other climbers see your page.</p>
            <button type="button" className="comment-post" onClick={openMyLibrary}>Open My Page</button>
          </div>
        ) : (
          <button
            type="button"
            className={`author-follow${isFollowing ? " is-following" : ""}`}
            aria-pressed={isFollowing}
            onClick={() => void toggleFollow(profile.id)}
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        )}
        {(about?.bio || measurements.length > 0) && (
          <div className="author-about">
            {about?.bio && <p>{about.bio}</p>}
            {measurements.length > 0 && <small>{measurements.join(' · ')}</small>}
          </div>
        )}
      </section>
      <section className="author-videos" aria-label="Public videos">
        <h2>{profile.account_visibility === 'private' ? 'Private account' : 'Public videos'}</h2>
        {profile.videos.length === 0 ? (
          <div className="comments-empty"><strong>{profile.account_visibility === 'private' ? 'This account is private' : 'No videos shared on this profile'}</strong><p>{profile.account_visibility === 'private' ? 'This climber’s full profile is hidden.' : 'Only videos shared on this profile appear here.'}</p></div>
        ) : (
          <ul className="author-video-grid">
            {profile.videos.map(video => (
              <li key={video.id}>
                <button type="button" onClick={() => openVideo(video)} aria-label={`Play ${video.title}`}>
                  <VideoThumbnail src={video.content_url} alt={`${video.title} first frame`} />
                  <span>{video.title}</span>
                  {video.share_as_beta && <small>Community Beta</small>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <div className="comments-error" role="alert"><p>{error}</p><button type="button" className="comment-post" onClick={() => void load(profile.videos.length)}>Try again</button></div>}
        {profile.videos.length < profile.public_video_count && !error && (
          <button type="button" className="replies-toggle comments-more" disabled={loading} onClick={() => void load(profile.videos.length)}>
            {loading ? "Loading…" : "Load more videos"}
          </button>
        )}
      </section>
      {shared?.calendar && (
        <section className="author-section" aria-label="Climbing days">
          <h2>Climbing days</h2>
          {shared.calendar.length === 0 ? <p className="author-empty">No climbing days shared yet.</p> : (
            <ul className="author-days">
              {[...shared.calendar].reverse().slice(0, 12).map(day => (
                <li key={`${day.day}-${day.gym}`}>
                  <time dateTime={day.day}>{new Date(`${day.day}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
                  <span>{day.gym}</span>
                  <small>{day.routes} {day.routes === 1 ? 'route' : 'routes'} · {day.attempts} {day.attempts === 1 ? 'video' : 'videos'}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {shared?.likes && <CollectionSection title="Liked videos" videos={shared.likes} openVideo={openVideo} />}
      {shared?.saves && <CollectionSection title="Saved videos" videos={shared.saves} openVideo={openVideo} />}
      {shared?.skeletons && (
        <section className="author-section" aria-label="Skeletons">
          <h2>Skeletons</h2>
          {shared.skeletons.length === 0 ? <p className="author-empty">No skeletons shared yet.</p> : (
            <ul className="author-video-grid">
              {shared.skeletons.map(skeleton => (
                <li key={skeleton.id}>
                  <video src={skeleton.content_url} controls muted playsInline preload="metadata" aria-label="Skeleton preview" />
                  {skeleton.is_mock && <small>Demo skeleton</small>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="author-section">
        <p className="author-privacy-note">Profile sections follow the climber’s privacy settings. Private videos are never shown here.</p>
      </section>
    </main>
  )
}

function CollectionSection({ title, videos, openVideo }: { title: string; videos: NonNullable<PublicPage['likes']>; openVideo: (video: UserVideo) => void }) {
  return (
    <section className="author-section" aria-label={title}>
      <h2>{title}</h2>
      {videos.length === 0 ? <p className="author-empty">Nothing here yet.</p> : (
        <ul className="author-video-grid">
          {videos.map(video => (
            <li key={video.id}>
              <button type="button" onClick={() => openVideo(video)} aria-label={`Play ${video.title}`}>
                <VideoThumbnail src={video.content_url} alt={`${video.title} first frame`} />
                <span>{video.title}</span>
                <small>@{video.username}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
