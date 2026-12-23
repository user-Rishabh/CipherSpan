import { Button } from '@/components/ui/button'
import { formatCount } from '@/lib/format'

interface TablePaginationProps {
  /** Names the navigation for screen readers. */
  label: string
  /** Zero-based. */
  page: number
  pageSize: number
  total: number
  totalLabel: string
  onPageChange: (page: number) => void
}

export function TablePagination({
  label,
  page,
  pageSize,
  total,
  totalLabel,
  onPageChange,
}: TablePaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground">
      <p role="status" className="tabular-nums">
        {totalLabel}
      </p>
      {pageCount > 1 && (
        <nav aria-label={label} className="flex items-center gap-3">
          <span className="tabular-nums">
            Page {formatCount(page + 1)} of {formatCount(pageCount)}
          </span>
          <Button variant="outline" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={page >= pageCount - 1}
            onClick={() => onPageChange(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  )
}
