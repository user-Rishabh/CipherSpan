import { Copy } from 'lucide-react'
import { Link, useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

/** Next step after a Drive scan. Needs no local scan. */
export function DriveDetectionPanel() {
  const { detection, detect } = useDriveDuplicates()
  const navigate = useNavigate()
  const totals = detection.status === 'completed' ? detection.result.totals : null

  return (
    <Card className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold">Duplicates in Google Drive</h2>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          {totals
            ? `${formatCount(totals.groupCount)} ${totals.groupCount === 1 ? 'group' : 'groups'} found, with ${formatBytes(totals.redundantBytes)} of potential redundant storage.`
            : 'Compare the sizes and checksums from Google to find identical files. No folder on this computer is needed.'}
        </p>
      </div>
      {totals ? (
        <Button asChild>
          <Link to={ROUTES.driveDuplicates}>View Duplicates</Link>
        </Button>
      ) : (
        <Button
          disabled={detection.status === 'detecting'}
          onClick={() => {
            detect()
            void navigate(ROUTES.driveDuplicates)
          }}
        >
          <Copy aria-hidden />
          Find Duplicates
        </Button>
      )}
    </Card>
  )
}
