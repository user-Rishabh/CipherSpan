import { Copy } from 'lucide-react'
import { Link, useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

/** Next step after hashing, shown on the scan page. Results open on the Duplicates page. */
export function DetectionPanel() {
  const { view, detect } = useDuplicateDetection()
  const navigate = useNavigate()

  if (view.status === 'unavailable') return null

  const totals = view.status === 'completed' ? view.result.totals : null
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold">Exact duplicates</h2>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          {totals
            ? `${formatCount(totals.groupCount)} ${totals.groupCount === 1 ? 'group' : 'groups'} found, with ${formatBytes(totals.recoverableBytes)} of potential recovery.`
            : 'Compare the hashes to find files with exactly the same content, whatever they are called.'}
        </p>
      </div>
      {totals ? (
        <Button asChild>
          <Link to={ROUTES.duplicates}>View Duplicates</Link>
        </Button>
      ) : (
        <Button
          disabled={view.status === 'detecting'}
          onClick={() => {
            detect()
            void navigate(ROUTES.duplicates)
          }}
        >
          <Copy aria-hidden />
          Find Exact Duplicates
        </Button>
      )}
    </Card>
  )
}
