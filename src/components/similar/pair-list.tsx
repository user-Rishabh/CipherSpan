import { CircleCheck } from 'lucide-react'
import { useMemo, useState } from 'react'

import { TablePagination } from '@/components/scanner/table-pagination'
import { PairCard } from '@/components/similar/pair-card'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Select } from '@/components/ui/select'
import type { SimilarSet, UnverifiedPair } from '@/core/similarity/similarity-types'
import { useScannerState } from '@/hooks/use-local-scanner'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { formatCount } from '@/lib/format'
import { listPairs, type DecisionFilter } from '@/lib/similar-list'

const PAGE_SIZE = 10

interface PairListProps {
  title: string
  entries: readonly (SimilarSet | UnverifiedPair)[]
}

export function PairList({ title, entries }: PairListProps) {
  const { decisions, decide } = useSimilarImages()
  const rootName = useScannerState(({ root }) => root?.name ?? '')
  const [filter, setFilter] = useState<DecisionFilter>('open')
  const [page, setPage] = useState(0)

  const pairs = useMemo(() => listPairs(entries, decisions), [entries, decisions])
  const decidedCount = pairs.filter(({ decision }) => decision !== null).length
  const visible = pairs.filter(({ decision }) => (decision !== null) === (filter === 'decided'))
  // A decision can empty the last page.
  const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1)
  const start = Math.min(page, lastPage) * PAGE_SIZE

  return (
    <section aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {decidedCount > 0 && (
          <Select
            value={filter}
            label="Show"
            className="w-48"
            options={[
              { value: 'open', label: `To look at (${formatCount(pairs.length - decidedCount)})` },
              { value: 'decided', label: `Decided (${formatCount(decidedCount)})` },
            ]}
            onChange={(value) => {
              setFilter(value)
              setPage(0)
            }}
          />
        )}
      </div>
      <Card className="mt-3 overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState
            icon={CircleCheck}
            title={filter === 'open' ? 'You have looked at all of them' : 'Nothing decided yet'}
            description={
              filter === 'open'
                ? 'Your choices are saved. You can change them under “Decided”.'
                : 'Your choices are listed here.'
            }
          />
        ) : (
          <ul className="divide-y">
            {visible.slice(start, start + PAGE_SIZE).map((pair) => (
              <li key={pair.key}>
                <PairCard pair={pair} rootName={rootName} onDecide={decide} />
              </li>
            ))}
          </ul>
        )}
        {visible.length > PAGE_SIZE && (
          <TablePagination
            label="Pages of the list"
            page={start / PAGE_SIZE}
            pageSize={PAGE_SIZE}
            total={visible.length}
            totalLabel={`${formatCount(visible.length)} pairs`}
            onPageChange={setPage}
          />
        )}
      </Card>
    </section>
  )
}
