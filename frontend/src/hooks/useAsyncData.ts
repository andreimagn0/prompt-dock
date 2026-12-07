"use client"

import { useEffect, useState } from "react"
import { getErrorMessage } from "@/api/api"

export type AsyncData<T> = {
  data: T | null
  error: string
  loading: boolean
  retry: () => void
}

type Result<T> = {
  data: T | null
  error: string
  load: unknown
  attempt: number
}

// Runs `load` and tracks its loading and error state. `load` must be stable
// (defined outside the component or wrapped in useCallback): a new function
// starts a new request. With `enabled: false` nothing runs and the state stays
// loading, for requests that wait on other data.
export function useAsyncData<T>(
  load: () => Promise<T>,
  { enabled = true }: { enabled?: boolean } = {}
): AsyncData<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T> | null>(null)

  useEffect(() => {
    if (!enabled) return
    let current = true

    load()
      .then((data) => {
        if (current) setResult({ data, error: "", load, attempt })
      })
      .catch((err: unknown) => {
        if (current) {
          setResult({ data: null, error: getErrorMessage(err), load, attempt })
        }
      })

    return () => {
      current = false
    }
  }, [load, enabled, attempt])

  // A result only counts for the request that produced it, so a retry or a
  // new `load` shows the loading state instead of the old data or error
  const settled =
    enabled && result?.load === load && result.attempt === attempt
      ? result
      : null

  return {
    data: settled?.data ?? null,
    error: settled?.error ?? "",
    loading: settled === null,
    retry: () => setAttempt((n) => n + 1),
  }
}
