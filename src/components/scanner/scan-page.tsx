import { PageHeader } from '@/components/layout/page-header'
import { FileListSection } from '@/components/scanner/file-list-section'
import { FindDuplicatesPanel } from '@/components/scanner/find-duplicates-panel'
import { FolderSelector } from '@/components/scanner/folder-selector'
import { ScanIntro } from '@/components/scanner/scan-intro'
import { ScanProgress } from '@/components/scanner/scan-progress'
import { ScanSummary } from '@/components/scanner/scan-summary'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { UnsupportedBrowser } from '@/components/scanner/unsupported-browser'
import { useFileSources } from '@/hooks/use-file-sources'
import { useIsCleaning } from '@/hooks/use-cleanup'
import { useIsHashing } from '@/hooks/use-hashing'
import { useLocalScanner } from '@/hooks/use-local-scanner'

export function ScanPage() {
  const { state, support, selectFolder, rescan, cancel } = useLocalScanner()
  const localSource = useFileSources().find((source) => source.kind === 'local')
  const isHashing = useIsHashing()
  const isCleaning = useIsCleaning()
  const { progress, root } = state
  // Taken from history so results stay visible while the folder picker is open.
  const outcome = state.history.find((scan) => scan.id === progress.scanId)?.status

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
            locked={isHashing || isCleaning}
            failureMessage={state.failureMessage}
            onSelect={selectFolder}
            onRescan={rescan}
          />
        ) : (
          !support.supported && <UnsupportedBrowser reason={support.reason} />
        )}

        {root && progress.status === 'scanning' && (
          <ScanProgress progress={progress} rootName={root.name} onCancel={cancel} />
        )}

        {root && outcome && (
          <>
            <ScanSummary status={outcome} progress={progress} issues={state.issues} />
            {outcome === 'completed' && progress.scanId && state.files.length > 0 && (
              <FindDuplicatesPanel
                scanId={progress.scanId}
                scannedFiles={state.files}
                totalBytes={progress.bytesDiscovered}
              />
            )}
            {/* After a failure, an empty list does not mean the folder is empty. */}
            {(outcome === 'completed' || state.files.length > 0) && (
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
