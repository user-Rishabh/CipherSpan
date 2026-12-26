import { PageHeader } from '@/components/layout/page-header'
import { CheckProgress, type CheckStep } from '@/components/scanner/check-progress'
import { CheckResult } from '@/components/scanner/check-result'
import { FileListSection } from '@/components/scanner/file-list-section'
import { FolderSelector } from '@/components/scanner/folder-selector'
import { MINIMUM_LOADING_MS } from '@/components/scanner/loading-screen'
import { ScanIntro } from '@/components/scanner/scan-intro'
import { ScanSummary } from '@/components/scanner/scan-summary'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { UnsupportedBrowser } from '@/components/scanner/unsupported-browser'
import { useFileSources } from '@/hooks/use-file-sources'
import { useIsCleaning } from '@/hooks/use-cleanup'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { chooseAndCheckFolder } from '@/hooks/use-find-duplicates'
import { useHashing, useIsHashing } from '@/hooks/use-hashing'
import { useLocalScanner } from '@/hooks/use-local-scanner'
import { useMinimumVisible } from '@/hooks/use-minimum-visible'
import { useSimilarImages } from '@/hooks/use-similar-images'

export function ScanPage() {
  const { state, support, cancel } = useLocalScanner()
  const localSource = useFileSources().find((source) => source.kind === 'local')
  const isHashing = useIsHashing()
  const hashing = useHashing()
  const { view } = useDuplicateDetection()
  const similar = useSimilarImages()
  const isCleaning = useIsCleaning()
  const { progress, root } = state
  // Taken from history so results stay visible while the folder picker is open.
  const outcome = state.history.find((scan) => scan.id === progress.scanId)?.status

  function getStep(): CheckStep | null {
    if (progress.status === 'scanning') return 'listing'
    if (isHashing) return 'reading'
    if (view.status === 'detecting') return 'comparing'
    return similar.status === 'running' ? 'pictures' : null
  }

  const stops = { listing: cancel, reading: hashing.cancel, pictures: similar.cancel }
  const step = getStep()
  const isShown = useMinimumVisible(step !== null, progress.scanId, MINIMUM_LOADING_MS)
  const { status: readingStatus, scanId: readingScanId } = hashing.state.progress
  // Someone who selects Stop, or has a problem to look at, shouldn't have to wait.
  const wasInterrupted =
    (outcome !== undefined && outcome !== 'completed') ||
    (readingScanId === progress.scanId &&
      (readingStatus === 'cancelled' || readingStatus === 'failed')) ||
    similar.status === 'cancelled' ||
    similar.status === 'failed'
  const isChecking = step !== null || (isShown && !wasInterrupted)

  // One screen at a time: choose a folder, wait, see the answer.
  if (root && isChecking) {
    return (
      <CheckProgress
        step={step ?? 'comparing'}
        rootName={root.name}
        scan={progress}
        reading={hashing.state.progress}
        pictures={similar.progress}
        onStop={step === null || step === 'comparing' ? null : stops[step]}
      />
    )
  }

  if (root && outcome && progress.scanId) {
    return (
      <div className="space-y-8">
        <CheckResult
          key={progress.scanId}
          scanId={progress.scanId}
          scanStatus={outcome}
          scannedFiles={state.files}
          rootName={root.name}
          locked={isCleaning || progress.status === 'requesting-permission'}
          scanFailure={state.failureMessage}
        />
        <ScanSummary progress={progress} issues={state.issues} />
        {state.files.length > 0 && (
          <FileListSection count={state.files.length}>
            <ScannedFilesTable key={progress.scanId} files={state.files} rootName={root.name} />
          </FileListSection>
        )}
      </div>
    )
  }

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
            locked={isCleaning}
            failureMessage={state.failureMessage}
            onSelect={() => void chooseAndCheckFolder()}
          />
        ) : (
          !support.supported && <UnsupportedBrowser reason={support.reason} />
        )}
        <ScanIntro />
      </div>
    </>
  )
}
