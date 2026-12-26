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

  const title = !totals
    ? 'Find duplicate files'
    : totals.redundantCopies === 0
      ? 'No duplicate files found'
      : `${formatCount(totals.redundantCopies)} duplicate ${totals.redundantCopies === 1 ? 'file' : 'files'} found`

  return (
    <Card className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          {totals
            ? totals.redundantCopies === 0
              ? 'Every file that could be compared is different.'
              : `You could free up to ${formatBytes(totals.redundantBytes)}. Nothing has been removed.`
            : 'CipherSpan now looks for files in your Google Drive that are exactly the same. Nothing is downloaded or changed.'}
        </p>
      </div>
      {totals ? (
        <Button asChild>
          <Link to={ROUTES.driveDuplicates}>
            {totals.redundantCopies === 0 ? 'See Details' : 'See Duplicates'}
          </Link>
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
          Find Duplicate Files
        </Button>
      )}
    </Card>
  )
}
