import { FolderOpen } from 'lucide-react'

import { PageHeader } from '@/components/layout/page-header'
import { CheckProgress, type CheckStep } from '@/components/scanner/check-progress'
import { FileListSection } from '@/components/scanner/file-list-section'
import { FindDuplicatesPanel } from '@/components/scanner/find-duplicates-panel'
import { FolderSelector } from '@/components/scanner/folder-selector'
import { ScanIntro } from '@/components/scanner/scan-intro'
import { ScanSummary } from '@/components/scanner/scan-summary'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { UnsupportedBrowser } from '@/components/scanner/unsupported-browser'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useFileSources } from '@/hooks/use-file-sources'
import { useIsCleaning } from '@/hooks/use-cleanup'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { checkFolderAgain, chooseAndCheckFolder } from '@/hooks/use-find-duplicates'
import { useHashing, useIsHashing } from '@/hooks/use-hashing'
import { useLocalScanner } from '@/hooks/use-local-scanner'
import { useMinimumVisible } from '@/hooks/use-minimum-visible'

/** Long enough to read what is going on, even if a small folder is checked in an instant. */
const MINIMUM_PROGRESS_MS = 1200

export function ScanPage() {
  const { state, support, cancel } = useLocalScanner()
  const localSource = useFileSources().find((source) => source.kind === 'local')
  const isHashing = useIsHashing()
  const hashing = useHashing()
  const { view } = useDuplicateDetection()
  const isCleaning = useIsCleaning()
  const { progress, root } = state
  // Taken from history so results stay visible while the folder picker is open.
  const outcome = state.history.find((scan) => scan.id === progress.scanId)?.status

  function getStep(): CheckStep | null {
    if (progress.status === 'scanning') return 'listing'
    if (isHashing) return 'reading'
    return view.status === 'detecting' ? 'comparing' : null
  }

  const step = getStep()
  const isShown = useMinimumVisible(step !== null, progress.scanId, MINIMUM_PROGRESS_MS)
  const { status: readingStatus, scanId: readingScanId } = hashing.state.progress
  // Someone who selects Stop, or has a problem to look at, shouldn't have to wait.
  const wasInterrupted =
    (outcome !== undefined && outcome !== 'completed') ||
    (readingScanId === progress.scanId &&
      (readingStatus === 'cancelled' || readingStatus === 'failed'))
  const isChecking = step !== null || (isShown && !wasInterrupted)

  return (
    <>
      <PageHeader
        title="My Computer"
        description="Find duplicate files in a folder on this computer. Looking never moves, changes or uploads anything."
      />

      <div className="mt-8 space-y-8">
        {support.supported && localSource ? (
          <FolderSelector
            source={localSource}
            status={progress.status}
            locked={isChecking || isCleaning}
            failureMessage={state.failureMessage}
            onSelect={() => void chooseAndCheckFolder()}
            onRescan={() => void checkFolderAgain()}
          />
        ) : (
          !support.supported && <UnsupportedBrowser reason={support.reason} />
        )}

        {root && isChecking && (
          <CheckProgress
            step={step ?? 'comparing'}
            rootName={root.name}
            scan={progress}
            reading={hashing.state.progress}
            onStop={step === 'listing' ? cancel : step === 'reading' ? hashing.cancel : null}
          />
        )}

        {root && outcome && !isChecking && (
          <>
            {outcome === 'completed' && state.files.length === 0 && (
              <Card>
                <EmptyState
                  icon={FolderOpen}
                  title="No files to compare"
                  description={`CipherSpan found no files it can check in ${root.name}. Choose another folder to look for duplicates.`}
                />
              </Card>
            )}
            {outcome === 'completed' && progress.scanId && state.files.length > 0 && (
              <FindDuplicatesPanel
                scanId={progress.scanId}
                scannedFiles={state.files}
                totalBytes={progress.bytesDiscovered}
              />
            )}
            <ScanSummary status={outcome} progress={progress} issues={state.issues} />
            {state.files.length > 0 && (
              <FileListSection count={state.files.length}>
                <ScannedFilesTable key={progress.scanId} files={state.files} rootName={root.name} />
              </FileListSection>
            )}
          </>
        )}

        {!root && <ScanIntro />}
      </div>
    </>
  )
}
