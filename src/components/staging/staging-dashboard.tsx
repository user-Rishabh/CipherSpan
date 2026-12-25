import { FileSearch, History } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { TablePagination } from '@/components/scanner/table-pagination'
import { StagingGroupCard } from '@/components/staging/staging-group-card'
import { STATUS_LABELS } from '@/components/staging/staging-labels'
import { StagingSummary } from '@/components/staging/staging-summary'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Select } from '@/components/ui/select'
import type { PlanSource } from '@/core/staging/staging-types'
import { useStagingContext } from '@/hooks/use-staging'
import { formatCount, formatDateTime } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { filterStagingGroups, getPlanName, sortStagingGroups } from '@/lib/staging-list'
import type { StagingSession, StagingStatus, StagingTotals } from '@/types'

const PAGE_SIZE = 20

type StatusFilter = StagingStatus | 'all'

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Any status' },
  ...(Object.keys(STATUS_LABELS) as StagingStatus[]).map((value) => ({
    value,
    label: STATUS_LABELS[value],
  })),
]

/** Master Intelligence links to one group by the name of its file. */
function getInitialQuery(state: unknown): string {
  const query = (state as { query?: unknown } | null)?.query
  return typeof query === 'string' ? query : ''
}

const SCAN_AGAIN: Record<PlanSource, string> = {
  local: 'scan the folder again',
  'google-drive': 'scan Google Drive again',
  cross: 'scan the folder and Google Drive again',
}

function StaleNotice({ session }: { session: StagingSession }) {
  const { source } = useStagingContext()
  const isDrive = source === 'google-drive'
  return (
    <Card role="note" className="flex gap-3 p-5 text-sm leading-relaxed">
      <History className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <p>
        This plan describes <span className="font-medium">{getPlanName(source, session)}</span> as it was on{' '}
        {formatDateTime(session.detectedAt)}. Files may have been changed, moved or deleted since.
        You can keep planning, but{' '}
        <Link
          to={isDrive ? ROUTES.drive : ROUTES.scan}
          className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          {SCAN_AGAIN[source]}
        </Link>{' '}
        before you act on it.
      </p>
    </Card>
  )
}

interface StagingDashboardProps {
  session: StagingSession
  totals: StagingTotals
  /** False when the files were not scanned and compared since this page was opened. */
  isCurrent: boolean
  /** Shown between the summary and the group list. */
  children?: ReactNode
}

export function StagingDashboard({
  session,
  totals,
  isCurrent,
  children,
}: StagingDashboardProps) {
  const { staging } = useStagingContext()
  const { groups, decisions } = session
  const { state } = useLocation()
  const [query, setQuery] = useState(() => getInitialQuery(state))
  const [status, setStatus] = useState<StatusFilter>('all')
  const [page, setPage] = useState(0)
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(new Set())

  const deferredQuery = useDeferredValue(query)
  const sorted = useMemo(() => sortStagingGroups(groups), [groups])
  const visible = useMemo(
    () => filterStagingGroups(sorted, decisions, deferredQuery, status, expandedIds),
    [sorted, decisions, deferredQuery, status, expandedIds],
  )

  // Collapsing a group can shorten a filtered list to fewer pages.
  const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * PAGE_SIZE

  function toggle(groupId: string) {
    const next = new Set(expandedIds)
    if (!next.delete(groupId)) {
      next.add(groupId)
      staging.startReview(groupId)
    }
    setExpandedIds(next)
  }

  return (
    <>
      {!isCurrent && <StaleNotice session={session} />}
      <StagingSummary session={session} totals={totals} isCurrent={isCurrent} />
      {children}

      <section aria-labelledby="review-heading">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 id="review-heading" className="font-semibold">
            Groups to review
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
              value={status}
              options={STATUS_OPTIONS}
              label="Filter by status"
              className="sm:w-48"
              onChange={(value) => {
                setStatus(value)
                setPage(0)
                // Groups left open would otherwise show up under every filter.
                setExpandedIds(new Set())
              }}
            />
          </div>
        </div>

        <Card className="mt-3 overflow-hidden">
          {visible.length === 0 ? (
            <EmptyState
              icon={FileSearch}
              title="No matching groups"
              description="Try a shorter word or another status."
            />
          ) : (
            <ul className="divide-y">
              {visible.slice(start, start + PAGE_SIZE).map((group) => (
                <li key={group.id}>
                  <StagingGroupCard
                    group={group}
                    decision={decisions[group.id]}
                    rootName={session.rootName}
                    expanded={expandedIds.has(group.id)}
                    onToggle={() => toggle(group.id)}
                  />
                </li>
              ))}
            </ul>
          )}
          <TablePagination
            label="Review group pages"
            page={currentPage}
            pageSize={PAGE_SIZE}
            total={visible.length}
            totalLabel={
              visible.length === groups.length
                ? `${formatCount(groups.length)} ${groups.length === 1 ? 'group' : 'groups'}`
                : `${formatCount(visible.length)} of ${formatCount(groups.length)} groups`
            }
            onPageChange={setPage}
          />
        </Card>
      </section>
    </>
  )
}
