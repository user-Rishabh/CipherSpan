import { useEffect, useState } from 'react'

/**
 * Whether to show that work is going on. Stays true for at least `minimumMs` per run, because
 * something that flashes by for a few milliseconds can't be read. `runId` names the run.
 */
export function useMinimumVisible(
  isActive: boolean,
  runId: string | null,
  minimumMs: number,
): boolean {
  // A run that had already ended when the page opened is not shown again.
  const [seenRun, setSeenRun] = useState(isActive ? null : runId)

  useEffect(() => {
    const timer = setTimeout(() => setSeenRun(runId), minimumMs)
    return () => clearTimeout(timer)
  }, [runId, minimumMs])

  return isActive || seenRun !== runId
}
