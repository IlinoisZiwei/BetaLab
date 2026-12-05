import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, type Session, type UserVideo } from '../../api'
import { socialApi, type SocialStats } from '../../features/community/social'
import type { AppController } from '../useAppController'
import { ClimbingCalendar } from "../../features/calendar/ClimbingCalendar"
import { LibraryPage } from './LibraryPage'
import '../../styles/my-page.css'

type Props = { session: Session; libraryProps: AppController['pages']['libraryScreen']; computeContent: ReactNode }
export function MyPage({ session, libraryProps, computeContent }: Props) {
  const [section, setSection] = useState<'library' | 'calendar'>('library')
  const [socialStats, setSocialStats] = useState<SocialStats | null>(null)
  const [socialStatsError, setSocialStatsError] = useState('')
  const [socialStatsLoading, setSocialStatsLoading] = useState(false)
  const socialRequest = useRef(0)
  const loadSocialStats = useCallback(async () => {
    const request = ++socialRequest.current
    setSocialStatsLoading(true)
    setSocialStatsError('')
    setSocialStatsError('')
    try {
      const stats = await socialApi.stats()
      if (request === socialRequest.current) setSocialStats(stats)
    } catch (error) {
      if (request !== socialRequest.current) return
      setSocialStatsError(error instanceof ApiError && error.status === 401
        ? 'Your session expired. Sign in again to load social statistics.'
        : (error as Error).message)
    } finally {
      if (request === socialRequest.current) setSocialStatsLoading(false)
    }
  }, [])
  useEffect(() => {
    setSocialStats(null)
    void loadSocialStats()
    return () => { socialRequest.current++ }
  }, [session.user.id, loadSocialStats])
  useEffect(() => {
    const open = () => setSection('library')
    window.addEventListener('open-my-skeletons', open)
    return () => window.removeEventListener('open-my-skeletons', open)
  }, [])
  const user = session.user
  const statItems: { label: string; value: number | undefined }[] = [
    {label:'Likes received', value:socialStats?.likes_received},
    {label:'Saves received', value:socialStats?.saves_received},
    {label:'Followers', value:socialStats?.followers},
    {label:'Following', value:socialStats?.following},
  ]
  const intro = <>
    {section === 'library' && <section className="my-page-profile" aria-label="My profile">
      <div className="my-page-identity">
        <span className="my-page-avatar" aria-hidden="true">{user.display_name.slice(0, 1).toUpperCase()}</span>
        <div><h1>{user.display_name}</h1><p>@{user.username}</p></div>
        <button type="button" onClick={() => libraryProps.go('profile')}>Edit profile</button>
      </div>
      {user.bio && <p className="my-page-bio">{user.bio}</p>}
      <dl className="my-page-stats" aria-label="Social statistics" aria-busy={socialStatsLoading}>
        {statItems.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value?.toLocaleString() ?? '—'}</dd></div>)}
      </dl>
      {socialStatsError && <div className="my-page-stats-error" role="alert">
        <span>{socialStatsError}</span>
        <button type="button" disabled={socialStatsLoading} onClick={() => void loadSocialStats()}>
          {socialStatsLoading ? 'Loading…' : 'Try again'}
        </button>
      </div>}
    </section>}
    <nav className="my-page-sections" aria-label="My Page sections">
      <button type="button" aria-pressed={section === 'library'} onClick={() => setSection('library')}>My Library</button>
      <button type="button" aria-pressed={section === 'calendar'} onClick={() => setSection('calendar')}>My Calendar</button>
    </nav>
  </>
  const openVideo = (video: UserVideo) => {
    const route = libraryProps.catalogRoutes.find((item) => item.id === video.route_id)
    if (!route) return
    libraryProps.setSelectedRoute(route)
    libraryProps.setSelectedGym(route.gym)
    libraryProps.setActiveAttemptId(video.id)
    libraryProps.setHasAttempt(true)
    libraryProps.setWorkspaceEntry('attempt')
    libraryProps.setWorkspaceSource(video.title)
    libraryProps.go('workspace')
  }
  if (section === 'library') return <LibraryPage {...libraryProps} pageIntro={intro} computeContent={computeContent} />
  return <main className="screen with-header library-page">
    {intro}
    <ClimbingCalendar key={session.user.id} session={session} catalog={libraryProps.calendarCatalog}
      videos={libraryProps.myVideos} openVideo={openVideo} />
  </main>
}
