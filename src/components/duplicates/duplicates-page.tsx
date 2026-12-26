import { CircleAlert, Copy, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router'

import { DuplicateGroups } from '@/components/duplicates/duplicate-groups'
import { DuplicateSummary } from '@/components/duplicates/duplicate-summary'
import { PageHeader } from '@/components/layout/page-header'
import { CategoryTabs } from '@/components/duplicates/category-tabs'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { useCleanup } from '@/hooks/use-cleanup'
import { useDuplicateDetection, type DetectionView } from '@/hooks/use-duplicate-detection'
import { useScannerState } from '@/hooks/use-local-scanner'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

type PendingView = Exclude<DetectionView, { status: 'completed' }>

const UNAVAILABLE = {
  'no-scan': {
    title: 'No folder scanned yet',
    description:
      'Choose a folder on this computer first. Its duplicate files will then be listed here.',
  },
  'no-hashes': {
    title: 'Your folder is scanned',
    description: 'CipherSpan still has to look inside the files to find exact copies.',
  },
  busy: {
    title: 'Still working on your files',
    description: 'Your results will be here as soon as this is finished.',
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
            <Button asChild variant={view.reason === 'no-scan' ? 'default' : 'outline'}>
              <Link to={ROUTES.scan}>
                {view.reason === 'busy' ? 'See Progress' : 'Open My Computer'}
              </Link>
            </Button>
          }
        />
      )
    case 'ready':
      return (
        <EmptyState
          icon={Copy}
          title="Ready to compare"
          description={`${formatCount(view.eligibleCount)} ${view.eligibleCount === 1 ? 'file is' : 'files are'} ready to be compared.`}
          action={<Button onClick={onDetect}>Find Duplicate Files</Button>}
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
  const { deletedIds } = useCleanup().state
  const deletedCount =
    view.status === 'completed'
      ? view.result.groups.flatMap(({ files }) => files).filter(({ id }) => deletedIds.has(id))
          .length
      : 0

  return (
    <>
      <PageHeader
        title="Duplicates"
        description="Files on this computer that are exactly the same inside, even if their names differ."
      />
      <CategoryTabs />
      <SectionTabs section="duplicates" />
      <div className="mt-8 space-y-8">
        {view.status === 'completed' ? (
          <>
            <DuplicateSummary totals={view.result.totals} deletedCount={deletedCount} />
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
