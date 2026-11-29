import { useState, useEffect, useRef, type RefObject } from "react"
import { api, ApiError, type Session, type Gym, type Route } from "../../api"

type Options = { session: Session | null; authEpoch: RefObject<number>; onExpired: () => void }

async function loadAllRoutes(signal: AbortSignal) {
  const limit = 100
  const routes: Route[] = []
  for (let offset = 0; ; offset += limit) {
    const { items } = await api<{ items: Route[] }>(
      `/routes?include_archived=true&limit=${limit}&offset=${offset}`,
      { signal },
    )
    routes.push(...items)
    if (items.length < limit) return routes
  }
}

export function useCatalog({ session, authEpoch, onExpired }: Options) {
  const [catalog, setCatalog] = useState<{
    gyms: Gym[]
    routes: Route[]
  } | null>(null)
  const [catalogError, setCatalogError] = useState("")
  const [catalogLoading, setCatalogLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const loadCatalog = async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    const epoch = authEpoch.current
    const current = () => !signal.aborted && epoch === authEpoch.current
    setCatalogLoading(true)
    setCatalogError("")
    try {
      const [g, routes] = await Promise.all([
        api<{ items: Gym[] }>("/gyms", { signal }),
        loadAllRoutes(signal),
      ])
      if (current()) setCatalog({ gyms: g.items, routes })
    } catch (error) {
      if (!current()) return
      if (error instanceof ApiError && error.status === 401) {
        onExpired()
      } else setCatalogError((error as Error).message)
    } finally {
      if (current()) setCatalogLoading(false)
    }
  }
  useEffect(() => {
    if (session) void loadCatalog()
    return () => request.current?.abort()
  }, [session?.user.id])
  const catalogGyms =
    catalog?.gyms.map((g) => ({
      name: g.name,
      place: g.location_label,
      count: g.active_route_count,
    })) ?? []
  const catalogRoutes =
    catalog?.routes.map((r) => ({
      id: r.id,
      gym: catalog.gyms.find((g) => g.id === r.gym_id)?.name ?? "",
      name: r.name,
      grade: r.grade,
      version: r.set_label,
      archived: r.archived,
      showArchiveBadge: true,
    })) ?? []

  return { catalog, setCatalog, catalogError, setCatalogError, catalogLoading, loadCatalog, catalogGyms, catalogRoutes }
}
