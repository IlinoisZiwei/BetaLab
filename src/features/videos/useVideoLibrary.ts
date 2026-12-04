import { useEffect, useReducer, useRef, useState } from "react"
import { api, type Session, type UserVideo } from "../../api"
import { emptyVideos, videoReducer } from "./videoState"

import type { VideoOrder } from "../community/videoOrder"

type Options = {
  session: Session | null
  screen: string
  routeId: string
  followingOnly: boolean
  order: VideoOrder
  gymId?: string
  grade?: string
  search: string
  onError: (message: string) => void
}

const PUBLIC_PAGE = 20

export function useVideoLibrary({
  session,
  screen,
  routeId,
  followingOnly,
  order, gymId, grade, search,
  onError,
}: Options) {
  const [videos, dispatch] = useReducer(videoReducer, undefined, emptyVideos)
  useEffect(() => {
    if (!session) return
    const controller = new AbortController()
    async function loadOwned() {
      const limit = 100
      const items: UserVideo[] = []
      for (let offset = 0; ; offset += limit) {
        const page = await api<{ items: UserVideo[] }>(
          `/videos?owned=true&limit=${limit}&offset=${offset}`, { signal: controller.signal },
        )
        items.push(...page.items)
        if (page.items.length < limit) break
      }
      if (!controller.signal.aborted) dispatch({ type: "replace", list: "owned", videos: items })
    }
    void loadOwned().catch((error) => {
      if (!controller.signal.aborted) onError(error.message)
    })
    return () => controller.abort()
  }, [session?.user.id])
  // B2.3: the public feed loads PUBLIC_PAGE videos at a time. It refreshes when Community
  // opens, but not when returning from the full-screen viewer, so loaded pages are kept.
  const [publicHasMore, setPublicHasMore] = useState(false)
  const [publicLoading, setPublicLoading] = useState(false)
  const [publicError, setPublicError] = useState("")
  const publicOffset = useRef(0)
  const publicQuery = new URLSearchParams({ owned: "false", following: String(followingOnly), sort: order })
  if (gymId) publicQuery.set("gym_id", gymId)
  if (grade) publicQuery.set("grade", grade)
  if (search) publicQuery.set("search", search)
  const queryKey = publicQuery.toString()

  const publicRequest = useRef<AbortController | null>(null)
  const loadPublic = async (reset: boolean, keep?: UserVideo) => {
    if (!session) return
    publicRequest.current?.abort()
    const controller = new AbortController()
    publicRequest.current = controller
    setPublicLoading(true)
    setPublicError("")
    try {
      const offset = reset ? 0 : publicOffset.current
      const result = await api<{ items: UserVideo[] }>(
        `/videos?${queryKey}&limit=${PUBLIC_PAGE}&offset=${offset}`,
        { signal: controller.signal },
      )
      if (controller.signal.aborted) return
      dispatch({ type: reset ? "replace" : "append", list: "public", videos: result.items })
      if (keep) dispatch({ type: "append", list: "public", videos: [keep] })
      publicOffset.current = offset + result.items.length
      setPublicHasMore(result.items.length === PUBLIC_PAGE)
    } catch (error) {
      if (!controller.signal.aborted) setPublicError((error as Error).message)
    } finally {
      if (!controller.signal.aborted) setPublicLoading(false)
    }
  }
  const lastScreen = useRef(screen)
  const lastQuery = useRef("")
  useEffect(() => {
    const previous = lastScreen.current
    lastScreen.current = screen
    if (session && screen === "community" && (previous !== "communityVideo" || lastQuery.current !== queryKey)) {
      lastQuery.current = queryKey
      publicOffset.current = 0
      setPublicHasMore(false)
      dispatch({ type: "replace", list: "public", videos: [] })
      void loadPublic(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, screen, queryKey, session?.user.height_cm, session?.user.arm_span_cm])
  useEffect(() => () => publicRequest.current?.abort(), [session?.user.id])
  const [betaRequestVersion, setBetaRequestVersion] = useState(0)
  const [betaRequest, setBetaRequest] = useState<{
    routeId: string
    loading: boolean
    error: string
  } | null>(null)
  useEffect(() => {
    if (!session || screen !== "workspace" || !routeId) return
    const controller = new AbortController()
    setBetaRequest({ routeId, loading: true, error: "" })
    void api<{ items: UserVideo[] }>(
      `/videos?owned=false&route_id=${encodeURIComponent(routeId)}&share_as_beta=true&sort=profile&limit=100`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return
        dispatch({ type: "replace", list: "beta", videos: result.items })
        setBetaRequest({ routeId, loading: false, error: "" })
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setBetaRequest({ routeId, loading: false, error: (error as Error).message })
      })
    return () => controller.abort()
  }, [session?.user.id, screen, routeId, betaRequestVersion, session?.user.height_cm, session?.user.arm_span_cm])

  function syncVideo(video: UserVideo) {
    const enriched = {
      ...video,
      username: session?.user.username,
      display_name: session?.user.display_name,
      height_cm: video.share_as_beta ? session?.user.height_cm : null,
      arm_span_cm: video.share_as_beta ? session?.user.arm_span_cm : null,
    }
    dispatch({ type: "upsert", video: enriched, routeId })
  }
  return {
    myVideos: videos.owned,
    publicVideos: videos.public,
    routeBetaVideos: videos.beta.filter(video => video.route_id === routeId),
    routeBetaLoading: betaRequest?.routeId !== routeId || betaRequest.loading,
    routeBetaError: betaRequest?.routeId === routeId ? betaRequest.error : "",
    retryRouteBeta: () => setBetaRequestVersion(version => version + 1),
    syncVideo,
    removeVideo: (id: string) => dispatch({ type: "remove", id }),
    resetVideos: () => {
      publicRequest.current?.abort()
      publicOffset.current = 0
      setBetaRequest(null)
      setPublicHasMore(false)
      setPublicError("")
      setPublicLoading(false)
      dispatch({ type: "reset" })
    },
    publicHasMore,
    publicLoading,
    publicError,
    loadMorePublic: () => loadPublic(false),
    retryPublic: () => loadPublic(publicOffset.current === 0),
    // Reload the first page; `keep` (a shared video outside it) stays in the feed for the viewer.
    refreshPublic: (keep?: UserVideo) => {
      if (keep) dispatch({ type: "append", list: "public", videos: [keep] })
      return loadPublic(true, keep)
    },
  }
}
