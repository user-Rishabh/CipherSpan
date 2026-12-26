import { Download } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { exportReport, type AnyCleanupReport } from '@/lib/report-export'

export function ReportExportButtons({ report }: { report: AnyCleanupReport }) {
  return (
    <>
      <Button variant="outline" onClick={() => exportReport(report, 'json')}>
        <Download aria-hidden />
        Download JSON
      </Button>
      <Button variant="outline" onClick={() => exportReport(report, 'csv')}>
        <Download aria-hidden />
        Download for Excel (CSV)
      </Button>
    </>
  )
}
