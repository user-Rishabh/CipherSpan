import { PageHeader } from '@/components/layout/page-header'
import { FolderSelector } from '@/components/scanner/folder-selector'
import { ScanProgress } from '@/components/scanner/scan-progress'
import { ScanSteps } from '@/components/scanner/scan-steps'
import { ScanSummary } from '@/components/scanner/scan-summary'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import { UnsupportedBrowser } from '@/components/scanner/unsupported-browser'
import { useFileSources } from '@/hooks/use-file-sources'
import { useLocalScanner } from '@/hooks/use-local-scanner'

export function ScanPage() {
  const { state, support, selectFolder, rescan, cancel } = useLocalScanner()
  const localSource = useFileSources().find((source) => source.kind === 'local')
  const { progress, root } = state
  // Taken from history so results stay visible while the folder picker is open.
  const outcome = state.history.find((scan) => scan.id === progress.scanId)?.status

  return (
    <>
      <PageHeader
        title="Scan Files"
        description="Choose a folder and CipherSpan lists every file inside it, including subfolders. Scanning only reads file details; it never moves, changes or uploads anything."
      />

      <div className="mt-8 space-y-8">
        {support.supported && localSource ? (
          <FolderSelector
            source={localSource}
            status={progress.status}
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
            {/* After a failure, an empty list does not mean the folder is empty. */}
            {(outcome === 'completed' || state.files.length > 0) && (
              <ScannedFilesTable key={progress.scanId} files={state.files} rootName={root.name} />
            )}
          </>
        )}

        {!root && <ScanSteps />}
      </div>
    </>
  )
}
