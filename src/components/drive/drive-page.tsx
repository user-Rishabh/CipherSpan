import { CloudCog } from 'lucide-react'

import { DriveConnectionCard } from '@/components/drive/drive-connection-card'
import { DriveFilesTable } from '@/components/drive/drive-files-table'
import { DriveScanProgressCard } from '@/components/drive/drive-scan-progress'
import { DriveScanSummary } from '@/components/drive/drive-scan-summary'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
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
        description="List your Drive files and see which ones can be compared exactly. CipherSpan reads file details only. It can't open, change or delete anything in your Drive."
      />
      <div className="mt-8 space-y-8">
        {!drive.isConfigured ? (
          <Card>
            <EmptyState
              icon={CloudCog}
              title="Google Drive isn't set up"
              description="This copy of CipherSpan has no Google client ID. Whoever runs it can add one by following “Google Drive setup” in the README."
            />
          </Card>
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
            {(status === 'completed' || files.length > 0) && (
              <DriveFilesTable key={scanId} files={files} />
            )}
          </>
        )}
      </div>
    </>
  )
}
