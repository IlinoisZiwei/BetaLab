import { useEffect, useRef, useState } from "react"
import { api, type Session } from "../../api"

type Challenge = {
  id: string
  route_id: string
  gym: string
  route: string
  grade: string
}
type ChallengeResponse = { challenge: Challenge | null }

const path = "/me/climbing-log/challenge"

export function useChallenge(session: Session | null) {
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    setChallenge(null)
    setReady(false)
    setBusy(false)
    setError("")
    if (!session) return
    const controller = new AbortController()
    api<ChallengeResponse>(path, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setChallenge(result.challenge)
        setReady(true)
      })
      .catch((issue: Error) => {
        if (!controller.signal.aborted) setError(issue.message)
      })
    return () => {
      controller.abort()
      request.current?.abort()
      request.current = null
    }
  }, [session?.user.id, refresh])

  async function mutate(endpoint: string, body?: { gym_id: string; grade: string | null }) {
    if (!session || request.current) return false
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError("")
    try {
      const result = await api<ChallengeResponse>(endpoint, {
        method: "POST", csrf: session.csrf_token, signal: controller.signal, body,
      })
      if (controller.signal.aborted) return false
      setChallenge(result.challenge)
      return true
    } catch (issue) {
      if (!controller.signal.aborted) setError((issue as Error).message)
      return false
    } finally {
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }

  return {
    current: challenge,
    ready,
    error,
    busy,
    retry: () => setRefresh((value) => value + 1),
    draw: (gymId: string, grade: string | null) => mutate(path, { gym_id: gymId, grade }),
    complete: (id: string) => mutate(`${path}/${id}/complete`),
  }
}
