import { FileSearch, History } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { ReviewSummary, SelectionBar } from '@/components/review/review-summary'
import { TablePagination } from '@/components/scanner/table-pagination'
import { StagingGroupCard } from '@/components/staging/staging-group-card'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Select } from '@/components/ui/select'
import type { PlanSource } from '@/core/staging/staging-types'
import type { ReviewPlan } from '@/hooks/use-review-plans'
import { StagingContext } from '@/hooks/use-staging'
import { formatCount, formatDateTime } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import {
  filterReviewItems,
  listReviewItems,
  type ReviewFilter,
  type ReviewItem,
} from '@/lib/review-list'
import { getPlanName, PLAN_LABELS } from '@/lib/staging-list'

const PAGE_SIZE = 20

/** Short lists need no search. */
const SEARCH_FROM = 6

const FILTERS: readonly { value: ReviewFilter; label: string }[] = [
  { value: 'all', label: 'All files' },
  { value: 'needs-review', label: 'Need your choice' },
  { value: 'staged', label: 'Selected' },
]

/** The recommendations page links to one group by the name of its file. */
function getInitialQuery(state: unknown): string {
  const query = (state as { query?: unknown } | null)?.query
  return typeof query === 'string' ? query : ''
}

const SCAN_AGAIN: Record<PlanSource, string> = {
  local: 'scan the folder again',
  'google-drive': 'scan Google Drive again',
  cross: 'scan the folder and Google Drive again',
}

function StaleNotice({ plan: { source, session } }: { plan: ReviewPlan }) {
  const isDrive = source === 'google-drive'
  return (
    <Card role="note" className="flex gap-3 p-5 text-sm leading-relaxed">
      <History className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <p>
        These results for <span className="font-medium">{getPlanName(source, session)}</span> are
        from {formatDateTime(session.detectedAt)}. Files may have changed since then, so{' '}
        <Link
          to={isDrive ? ROUTES.drive : ROUTES.scan}
          className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {SCAN_AGAIN[source]}
        </Link>{' '}
        before you remove anything.
      </p>
    </Card>
  )
}

interface ReviewDashboardProps {
  plans: readonly ReviewPlan[]
}

/** Reviews one plan, or several together. Every group still belongs to its own plan. */
export function ReviewDashboard({ plans }: ReviewDashboardProps) {
  const { state } = useLocation()
  const [query, setQuery] = useState(() => getInitialQuery(state))
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [page, setPage] = useState(0)
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(new Set())
  const headingRef = useRef<HTMLHeadingElement>(null)

  const deferredQuery = useDeferredValue(query)
  const items = useMemo(() => listReviewItems(plans), [plans])
  const visible = useMemo(
    () => filterReviewItems(items, deferredQuery, filter, expandedKeys),
    [items, deferredQuery, filter, expandedKeys],
  )

  // Collapsing a group can shorten a filtered list to fewer pages.
  const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * PAGE_SIZE

  function toggle({ key, plan, group }: ReviewItem<ReviewPlan>) {
    const next = new Set(expandedKeys)
    if (!next.delete(key)) {
      next.add(key)
      plan.staging.startReview(group.id)
    }
    setExpandedKeys(next)
  }

  /** Lists only what needs a decision, with the first group open. */
  function showOpen() {
    const [first] = filterReviewItems(items, '', 'needs-review', new Set())
    setQuery('')
    setFilter('needs-review')
    setPage(0)
    setExpandedKeys(new Set(first ? [first.key] : []))
    first?.plan.staging.startReview(first.group.id)
    headingRef.current?.focus()
  }

  return (
    <>
      {plans
        .filter(({ isCurrent }) => !isCurrent)
        .map((plan) => (
          <StaleNotice key={plan.source} plan={plan} />
        ))}
      <ReviewSummary plans={plans} onShowOpen={showOpen} />

      <section aria-labelledby="review-heading" hidden={items.length === 0}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2
            id="review-heading"
            ref={headingRef}
            tabIndex={-1}
            className="scroll-mt-20 rounded-sm font-semibold outline-none"
          >
            Your files
          </h2>
          <div
            className="flex flex-col gap-3 sm:flex-row"
            hidden={items.length < SEARCH_FROM && filter === 'all' && query === ''}
          >
            <SearchInput
              value={query}
              label="Search by name or location"
              className="sm:w-64"
              onChange={(value) => {
                setQuery(value)
                setPage(0)
              }}
            />
            <Select
              value={filter}
              options={FILTERS}
              label="Show"
              className="sm:w-48"
              onChange={(value) => {
                setFilter(value)
                setPage(0)
                // Groups left open would otherwise show up under every filter.
                setExpandedKeys(new Set())
              }}
            />
          </div>
        </div>

        <Card className="mt-3 overflow-hidden">
          {visible.length === 0 ? (
            <EmptyState
              icon={FileSearch}
              title={filter === 'needs-review' ? 'Nothing left to choose' : 'Nothing matches'}
              description={
                filter === 'needs-review'
                  ? 'CipherSpan has a suggestion for every other file, or you have chosen already.'
                  : 'Try a shorter word or another filter.'
              }
            />
          ) : (
            <ul className="divide-y">
              {visible.slice(start, start + PAGE_SIZE).map((item) => {
                const { key, plan, group } = item
                return (
                  <li key={key}>
                    <StagingContext value={plan}>
                      <StagingGroupCard
                        group={group}
                        decision={plan.session.decisions[group.id]}
                        context={plan.context}
                        placeLabel={PLAN_LABELS[plan.source]}
                        expanded={expandedKeys.has(key)}
                        onToggle={() => toggle(item)}
                      />
                    </StagingContext>
                  </li>
                )
              })}
            </ul>
          )}
          <TablePagination
            label="Pages of the list"
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={visible.length}
            totalLabel={
              visible.length === items.length
                ? `${formatCount(items.length)} ${items.length === 1 ? 'file' : 'files'}`
                : `${formatCount(visible.length)} of ${formatCount(items.length)} files`
            }
            onPageChange={setPage}
          />
        </Card>
      </section>
      <SelectionBar plans={plans} />
    </>
  )
}
