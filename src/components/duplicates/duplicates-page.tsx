import { CircleAlert, Copy, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router'

import { DuplicateGroups } from '@/components/duplicates/duplicate-groups'
import { DuplicateSummary } from '@/components/duplicates/duplicate-summary'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useDuplicateDetection, type DetectionView } from '@/hooks/use-duplicate-detection'
import { useScannerState } from '@/hooks/use-local-scanner'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

type PendingView = Exclude<DetectionView, { status: 'completed' }>

const UNAVAILABLE = {
  'no-scan': {
    title: 'No files to compare yet',
    description: 'Scan a folder and calculate its file hashes first. Then you can find duplicates here.',
  },
  'no-hashes': {
    title: 'File hashes are needed first',
    description:
      'Duplicates are found by comparing the full content of files. Calculate the file hashes for your scan, then come back.',
  },
  busy: {
    title: 'Files are still being processed',
    description: 'You can find duplicates once the current scan and its file hashes are finished.',
  },
} as const

function PendingDetection({ view, onDetect }: { view: PendingView; onDetect: () => void }) {
  switch (view.status) {
    case 'unavailable':
      return (
        <EmptyState
          icon={Copy}
          {...UNAVAILABLE[view.reason]}
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.scan}>Go to Local Files</Link>
            </Button>
          }
        />
      )
    case 'ready':
      return (
        <EmptyState
          icon={Copy}
          title="Ready to compare"
          description={`${formatCount(view.eligibleCount)} hashed ${view.eligibleCount === 1 ? 'file' : 'files'} can be compared by size and full content.`}
          action={<Button onClick={onDetect}>Find Exact Duplicates</Button>}
        />
      )
    case 'detecting':
      return (
        <p role="status" className="flex items-center justify-center gap-2.5 px-6 py-16 text-sm">
          <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
          Comparing files
        </p>
      )
    case 'failed':
      return (
        <div role="alert">
          <EmptyState
            icon={CircleAlert}
            title="Duplicates couldn't be found"
            description="Something went wrong while comparing the files. Your files were not affected."
            action={<Button onClick={onDetect}>Try Again</Button>}
          />
        </div>
      )
  }
}

export function DuplicatesPage() {
  const { view, detect } = useDuplicateDetection()
  const rootName = useScannerState(({ root }) => root?.name ?? '')

  return (
    <>
      <PageHeader
        title="Duplicate Groups"
        description="Files with exactly the same content, whatever their names or folders."
      />
      <SectionTabs section="duplicates" />
      <div className="mt-8 space-y-8">
        {view.status === 'completed' ? (
          <>
            <DuplicateSummary totals={view.result.totals} />
            <DuplicateGroups groups={view.result.groups} rootName={rootName} />
          </>
        ) : (
          <Card>
            <PendingDetection view={view} onDetect={detect} />
          </Card>
        )}
      </div>
    </>
  )
}
