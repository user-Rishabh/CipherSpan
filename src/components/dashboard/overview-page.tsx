import { ScanSearch } from 'lucide-react'
import { Link } from 'react-router'

import { RecentScans } from '@/components/dashboard/recent-scans'
import { SourceStatus } from '@/components/dashboard/source-status'
import { SummaryCards } from '@/components/dashboard/summary-cards'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { useFileSources } from '@/hooks/use-file-sources'
import { useScannerState } from '@/hooks/use-local-scanner'
import { useScanHistory } from '@/hooks/use-scan-history'
import { ROUTES } from '@/lib/routes'

export function OverviewPage() {
  const sources = useFileSources()
  const history = useScanHistory()
  const isScanning = useScannerState((state) => state.progress.status === 'scanning')

  return (
    <>
      <PageHeader
        title="Your files, under control."
        documentTitle="Overview"
        description="CipherSpan finds exact duplicates across your computer and Google Drive, suggests which copy to keep, and leaves every decision to you."
        action={
          <Button asChild size="lg" className="self-start md:self-end">
            <Link to={ROUTES.scan}>
              <ScanSearch aria-hidden />
              {isScanning ? 'View Scan in Progress' : 'Start New Scan'}
            </Link>
          </Button>
        }
      />
      <div className="mt-10 space-y-10">
        <SourceStatus sources={sources} />
        <SummaryCards history={history} />
        <RecentScans history={history} />
      </div>
    </>
  )
}
