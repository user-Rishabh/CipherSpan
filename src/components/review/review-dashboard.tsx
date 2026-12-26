import { FileSearch, History } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { ReviewSummary } from '@/components/review/review-summary'
import { TablePagination } from '@/components/scanner/table-pagination'
import { StagingGroupCard } from '@/components/staging/staging-group-card'
import { STATUS_LABELS } from '@/components/staging/staging-labels'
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
import type { StagingStatus } from '@/types'

const PAGE_SIZE = 20

const FILTERS: readonly { value: ReviewFilter; label: string }[] = [
  { value: 'all', label: 'All groups' },
  { value: 'needs-review', label: 'Need your review' },
  { value: 'suggested', label: 'Confident suggestions' },
  ...(Object.keys(STATUS_LABELS) as StagingStatus[]).map((value) => ({
    value,
    label: STATUS_LABELS[value],
  })),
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
        from {formatDateTime(session.detectedAt)}. Files may have changed since then. You can keep
        choosing one by one, but{' '}
        <Link
          to={isDrive ? ROUTES.drive : ROUTES.scan}
          className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {SCAN_AGAIN[source]}
        </Link>{' '}
        before you select many files at once or remove anything.
      </p>
    </Card>
  )
}

interface ReviewDashboardProps {
  plans: readonly ReviewPlan[]
  /** Shown between the summary and the group list. */
  children?: ReactNode
}

/** Reviews one plan, or several together. Every group still belongs to its own plan. */
export function ReviewDashboard({ plans, children }: ReviewDashboardProps) {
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
  function reviewIndividually() {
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
      <ReviewSummary plans={plans} onReviewIndividually={reviewIndividually} />
      {children}

      <section aria-labelledby="review-heading">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2
            id="review-heading"
            ref={headingRef}
            tabIndex={-1}
            className="scroll-mt-20 rounded-sm font-semibold outline-none"
          >
            Files to review
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row">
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
              label="Filter groups"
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
              title={filter === 'needs-review' ? 'Nothing left to review' : 'Nothing matches'}
              description={
                filter === 'needs-review'
                  ? 'Every remaining group has a clear suggestion or your own choice.'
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
            label="Review group pages"
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={visible.length}
            totalLabel={
              visible.length === items.length
                ? `${formatCount(items.length)} ${items.length === 1 ? 'group' : 'groups'}`
                : `${formatCount(visible.length)} of ${formatCount(items.length)} groups`
            }
            onPageChange={setPage}
          />
        </Card>
      </section>
    </>
  )
}
