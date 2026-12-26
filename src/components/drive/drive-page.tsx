import { DriveConfigError } from '@/components/drive/drive-config-error'
import { DriveConnectionCard } from '@/components/drive/drive-connection-card'
import { DriveDetectionPanel } from '@/components/drive/drive-detection-panel'
import { DriveFilesTable } from '@/components/drive/drive-files-table'
import { DriveScanProgressCard } from '@/components/drive/drive-scan-progress'
import { DriveScanSummary } from '@/components/drive/drive-scan-summary'
import { PageHeader } from '@/components/layout/page-header'
import { FileListSection } from '@/components/scanner/file-list-section'
import { useGoogleDrive } from '@/hooks/use-google-drive'

export function DrivePage() {
  const drive = useGoogleDrive()
  const { progress, files, failure } = drive.scan
  const { status, scanId } = progress
  const isFinished = status === 'completed' || status === 'cancelled' || status === 'failed'

  return (
    <>
      <PageHeader
        title="Google Drive"
        description="Find duplicate files in your Google Drive. CipherSpan only sees file details, such as names and sizes. Looking never changes anything."
      />
      <div className="mt-8 space-y-8">
        {drive.configStatus !== 'ready' ? (
          <DriveConfigError problem={drive.configStatus} />
        ) : (
          <DriveConnectionCard
            auth={drive.auth}
            isScanning={status === 'scanning'}
            hasScanned={isFinished}
            onConnect={drive.connect}
            onCancelConnect={drive.cancelConnect}
            onDisconnect={drive.disconnect}
            onScan={() => void drive.startScan()}
          />
        )}
        {status === 'scanning' && (
          <DriveScanProgressCard progress={progress} onCancel={drive.cancelScan} />
        )}
        {isFinished && (
          <>
            <DriveScanSummary status={status} progress={progress} failure={failure} />
            {files.length > 0 && <DriveDetectionPanel />}
            {(status === 'completed' || files.length > 0) && (
              <FileListSection count={files.length}>
                <DriveFilesTable key={scanId} files={files} />
              </FileListSection>
            )}
          </>
        )}
      </div>
    </>
  )
}
