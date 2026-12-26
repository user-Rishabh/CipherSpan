import { FolderSearch } from 'lucide-react'

import { LoadingScreen } from '@/components/scanner/loading-screen'
import type { CrossMatches } from '@/hooks/use-cross-matches'
import { formatBytes, formatCount } from '@/lib/format'

const STEPS = ['Reading files that could be in Google Drive', 'Comparing them'] as const

/** Shown while files are read that only now can have a copy, because of their size in Drive. */
export function ReadingForDrive({
  rootName,
  reading: { progress, cancel },
}: {
  rootName: string
  reading: CrossMatches['reading']
}) {
  const done = progress.filesHashed + progress.filesFailed
  return (
    <LoadingScreen
      icon={FolderSearch}
      title={`Comparing ${rootName} with Google Drive`}
      detail={`${formatCount(done)} of ${formatCount(progress.totalFiles)} files read, ${formatBytes(progress.bytesProcessed)}`}
      percent={Math.floor(progress.fraction * 100)}
      steps={STEPS}
      currentIndex={0}
      note="These files have the same size as a file in Google Drive, so CipherSpan looks inside them. Your earlier results stay as they are, and nothing is uploaded."
      onStop={cancel}
    />
  )
}
