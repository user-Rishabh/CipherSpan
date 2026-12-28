import { CloudCog } from 'lucide-react'

import { DriveCheckResult } from '@/components/drive/drive-check-result'
import { DriveConfigError } from '@/components/drive/drive-config-error'
import { DriveConnectionCard } from '@/components/drive/drive-connection-card'
import { DriveFilesTable } from '@/components/drive/drive-files-table'
import { DriveScanSummary } from '@/components/drive/drive-scan-summary'
import { PageHeader } from '@/components/layout/page-header'
import { FileListSection } from '@/components/scanner/file-list-section'
import { LoadingScreen, MINIMUM_LOADING_MS } from '@/components/scanner/loading-screen'
import { checkDrive, useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useGoogleDrive } from '@/hooks/use-google-drive'
import { useMinimumVisible } from '@/hooks/use-minimum-visible'
import { formatCount } from '@/lib/format'

/** Drive files are compared by details that Google sends. They are not opened. */
const STEPS = ['Finding your files', 'Comparing them'] as const

export function DrivePage() {
  const drive = useGoogleDrive()
  const { detection, coverage } = useDriveDuplicates()
  const { progress, files } = drive.scan
  const { status, scanId, waitingMs, filesDiscovered } = progress
  const isScanning = status === 'scanning'
  const isActive = isScanning || detection.status === 'detecting'
  const isShown = useMinimumVisible(isActive, scanId, MINIMUM_LOADING_MS)

  // One screen at a time: connect, wait, see the answer. After Stop or a problem, no more waiting.
  if (isActive || (isShown && status === 'completed')) {
    return (
      <LoadingScreen
        icon={CloudCog}
        title="Checking Google Drive for duplicates"
        detail={
          waitingMs === null
            ? `${formatCount(filesDiscovered)} ${filesDiscovered === 1 ? 'file' : 'files'} found`
            : `Google needs a moment. Trying again in about ${Math.ceil(waitingMs / 1000)} s.`
        }
        percent={null}
        steps={STEPS}
        currentIndex={isScanning ? 0 : 1}
        note="CipherSpan only sees file details, such as names and sizes. Nothing is downloaded or changed. You can use other pages meanwhile."
        onStop={isScanning ? drive.cancelScan : null}
      />
    )
  }

  if (status === 'completed' || status === 'cancelled' || status === 'failed') {
    return (
      <div className="space-y-8">
        <DriveCheckResult
          key={scanId}
          auth={drive.auth}
          onCancelConnect={drive.cancelConnect}
          onDisconnect={drive.disconnect}
        />
        <DriveScanSummary progress={progress} unresolved={coverage?.unresolved} />
        {files.length > 0 && (
          <FileListSection count={files.length}>
            <DriveFilesTable key={scanId} files={files} unresolved={coverage?.unresolved} />
          </FileListSection>
        )}
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title="Google Drive"
        description="Find duplicate files in your Google Drive. CipherSpan only sees file details, such as names and sizes. Looking never changes anything."
      />
      <div className="mt-8">
        {drive.configStatus !== 'ready' ? (
          <DriveConfigError problem={drive.configStatus} />
        ) : (
          <DriveConnectionCard
            auth={drive.auth}
            onConnect={drive.connect}
            onCancelConnect={drive.cancelConnect}
            onDisconnect={drive.disconnect}
            onScan={() => void checkDrive()}
          />
        )}
      </div>
    </>
  )
}
