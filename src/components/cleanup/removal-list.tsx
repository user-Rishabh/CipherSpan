import { useState, type ReactNode } from 'react'

import { FileThumbnail } from '@/components/review/file-thumbnail'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Button } from '@/components/ui/button'
import type { PlanSource } from '@/core/staging/staging-types'
import { useReviewPlans } from '@/hooks/use-review-plans'
import { formatBytes, formatCount } from '@/lib/format'

const PAGE_SIZE = 10

export interface RemovalItem {
  fileId: string
  groupId: string
  source: PlanSource
  name: string
  /** Where the file is, in words. */
  place: string
  sizeBytes: number
  /** The copy that stays, with its place. */
  keptPlace: string
  /** A link to look at the file. */
  link?: ReactNode
  /** Anything the user should know before the file goes. */
  notes?: readonly string[]
}

/** The files that go. There is nothing to select here, only to take off again. */
export function RemovalList({ items }: { items: readonly RemovalItem[] }) {
  const [page, setPage] = useState(0)
  const plans = useReviewPlans()
  const start = Math.min(page, Math.floor((items.length - 1) / PAGE_SIZE)) * PAGE_SIZE

  function keep({ source, groupId, fileId }: RemovalItem) {
    const plan = plans[source]
    plan?.staging.setFileStaged(groupId, fileId, false, plan.context)
  }

  return (
    <>
      <ul className="divide-y border-t" aria-label="Files to remove">
        {items.slice(start, start + PAGE_SIZE).map((item) => (
          <li
            key={item.fileId}
            className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <FileThumbnail file={{ id: item.fileId, name: item.name }} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium break-words">{item.name}</p>
                <p className="mt-0.5 break-words text-muted-foreground">
                  {item.place}, {formatBytes(item.sizeBytes)}
                </p>
                <p className="mt-0.5 break-words">
                  <span className="text-success">You keep</span> {item.keptPlace}
                </p>
                {item.notes?.map((note) => (
                  <p key={note} className="mt-1 text-destructive">
                    {note}
                  </p>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 max-sm:pl-12">
              {item.link}
              <Button
                variant="ghost"
                aria-label={`Don't remove ${item.name}`}
                onClick={() => keep(item)}
              >
                Don't Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {items.length > PAGE_SIZE && (
        <TablePagination
          label="Pages of the list"
          page={start / PAGE_SIZE}
          pageSize={PAGE_SIZE}
          total={items.length}
          totalLabel={`${formatCount(items.length)} files`}
          onPageChange={setPage}
        />
      )}
    </>
  )
}
