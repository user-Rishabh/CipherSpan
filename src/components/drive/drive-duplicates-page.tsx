import { CircleAlert, Copy, LoaderCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { DriveDuplicateSummary } from '@/components/drive/drive-duplicate-summary'
import { DriveGroupCard } from '@/components/drive/drive-group-card'
import { DriveUnverifiedFiles } from '@/components/drive/drive-unverified-files'
import { DuplicateGroups } from '@/components/duplicates/duplicate-groups'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { MY_DRIVE } from '@/core/drive/drive-index'
import { useTrashedIds } from '@/hooks/use-drive-cleanup'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { DuplicateGroup } from '@/types'

function getTrashedBytes(groups: readonly DuplicateGroup[], ids: ReadonlySet<string>): number {
  return groups.reduce(
    (total, { files, sizeBytes }) =>
      total + files.filter(({ id }) => ids.has(id)).length * sizeBytes,
    0,
  )
}

export function DriveDuplicatesPage() {
  const { scan, detection, detect } = useDriveDuplicates()
  const { progress, files } = scan
  const trashedIds = useTrashedIds()

  function getContent(): ReactNode {
    if (detection.status === 'completed') {
      const { groups, totals, unverified } = detection.result
      return (
        <>
          <DriveDuplicateSummary
            totals={totals}
            isScanComplete={progress.status === 'completed'}
            trashedBytes={getTrashedBytes(groups, trashedIds)}
          />
          <DuplicateGroups
            groups={groups}
            rootName={MY_DRIVE}
            renderGroup={(group) => <DriveGroupCard group={group} />}
          />
          <DriveUnverifiedFiles unverified={unverified} />
        </>
      )
    }
    if (detection.status === 'detecting') {
      return (
        <Card>
          <p role="status" className="flex items-center justify-center gap-2.5 px-6 py-16 text-sm">
            <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
            Comparing files
          </p>
        </Card>
      )
    }
    if (progress.status === 'scanning' || files.length === 0) {
      const isScanning = progress.status === 'scanning'
      return (
        <Card>
          <EmptyState
            icon={Copy}
            title={isScanning ? 'Google Drive is being scanned' : 'No Drive files to compare yet'}
            description={
              isScanning
                ? 'You can find duplicates once the scan is finished.'
                : 'Connect Google Drive and scan it first. You do not need to scan a folder on this computer.'
            }
            action={
              <Button asChild variant="outline">
                <Link to={ROUTES.drive}>Go to Drive Files</Link>
              </Button>
            }
          />
        </Card>
      )
    }
    const hasFailed = detection.status === 'failed'
    return (
      <Card role={hasFailed ? 'alert' : undefined}>
        <EmptyState
          icon={hasFailed ? CircleAlert : Copy}
          title={hasFailed ? "Duplicates couldn't be found" : 'Ready to compare'}
          description={
            hasFailed
              ? 'Something went wrong while comparing the files. Your files were not affected.'
              : `${formatCount(files.length)} Drive ${files.length === 1 ? 'file' : 'files'} can be checked by size and by the checksums from Google.`
          }
          action={<Button onClick={detect}>{hasFailed ? 'Try Again' : 'Find Duplicates'}</Button>}
        />
      </Card>
    )
  }

  return (
    <>
      <PageHeader
        title="Duplicate Groups"
        documentTitle="Google Drive Duplicate Groups"
        description="Files within your Google Drive that have exactly the same content, whatever their names or folders."
      />
      <SectionTabs section="duplicates" />
      <div className="mt-8 space-y-8">{getContent()}</div>
    </>
  )
}
