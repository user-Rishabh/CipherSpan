import { useMemo } from 'react'

import { HashingProgress } from '@/components/scanner/hashing-progress'
import { HashingStart } from '@/components/scanner/hashing-start'
import { HashingSummary } from '@/components/scanner/hashing-summary'
import { useHashing } from '@/hooks/use-hashing'
import type { FileNode } from '@/types'

interface HashingPanelProps {
  scanId: string
  files: readonly FileNode[]
  totalBytes: number
}

/** Hashing controls for one completed scan. */
export function HashingPanel({ scanId, files, totalBytes }: HashingPanelProps) {
  const { state, hashRemaining, hashAllAgain, cancel } = useHashing()
  const { progress, failures, failureMessage } = state
  const unhashedCount = useMemo(
    () => files.filter((file) => file.hashStatus !== 'hashed').length,
    [files],
  )

  // Progress left over from an earlier scan says nothing about this one.
  if (progress.scanId !== scanId || progress.status === 'idle') {
    return <HashingStart totalBytes={totalBytes} onStart={hashRemaining} />
  }
  if (progress.status === 'preparing' || progress.status === 'hashing') {
    return <HashingProgress progress={progress} onCancel={cancel} />
  }
  return (
    <HashingSummary
      progress={progress}
      failures={failures}
      failureMessage={failureMessage}
      unhashedCount={unhashedCount}
      onHashRemaining={hashRemaining}
      onHashAllAgain={hashAllAgain}
    />
  )
}
