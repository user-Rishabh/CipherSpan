import { FileSearch } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'

import { TablePagination } from '@/components/scanner/table-pagination'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Select } from '@/components/ui/select'
import { filterFound, type FoundFilter, type FoundRow } from '@/lib/found-list'
import { formatCount } from '@/lib/format'

const PAGE_SIZE = 20

/** Short lists need no search. */
const SEARCH_FROM = 6

const MATCHES: readonly { value: FoundFilter['match']; label: string }[] = [
  { value: 'all', label: 'All matches' },
  { value: 'exact', label: 'Exact copies' },
  { value: 'similar', label: 'Similar' },
  { value: 'possible', label: 'Maybe similar' },
]

const KINDS: readonly { value: FoundFilter['kind']; label: string }[] = [
  { value: 'all', label: 'All file types' },
  { value: 'picture', label: 'Pictures' },
  { value: 'document', label: 'Documents' },
  { value: 'other', label: 'Other files' },
]

const NO_FILTER: FoundFilter = { query: '', match: 'all', kind: 'all' }

/** Everything that was found, whatever kind of match it is. Nothing can be selected here. */
export function FoundList({ rows }: { rows: readonly FoundRow[] }) {
  const [filter, setFilter] = useState(NO_FILTER)
  const [page, setPage] = useState(0)
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set())
  const deferred = useDeferredValue(filter)
  const visible = useMemo(() => filterFound(rows, deferred), [rows, deferred])

  const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * PAGE_SIZE

  function update(change: Partial<FoundFilter>) {
    setFilter({ ...filter, ...change })
    setPage(0)
  }

  function toggle(key: string) {
    const next = new Set(openKeys)
    if (!next.delete(key)) next.add(key)
    setOpenKeys(next)
  }

  return (
    <section aria-labelledby="found-heading">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 id="found-heading" className="font-semibold">
          Files found
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row" hidden={rows.length < SEARCH_FROM}>
          <SearchInput
            value={filter.query}
            label="Search by name or location"
            className="sm:w-64"
            onChange={(query) => update({ query })}
          />
          <Select
            value={filter.match}
            options={MATCHES}
            label="Kind of match"
            className="sm:w-40"
            onChange={(match) => update({ match })}
          />
          <Select
            value={filter.kind}
            options={KINDS}
            label="File type"
            className="sm:w-40"
            onChange={(kind) => update({ kind })}
          />
        </div>
      </div>

      <Card className="mt-3 overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="Nothing matches"
            description="Try a shorter word or another filter."
          />
        ) : (
          <ul className="divide-y">
            {visible.slice(start, start + PAGE_SIZE).map(({ key, render }) => (
              <li key={key}>{render(openKeys.has(key), () => toggle(key))}</li>
            ))}
          </ul>
        )}
        <TablePagination
          label="Pages of the list"
          page={currentPage}
          pageSize={PAGE_SIZE}
          total={visible.length}
          totalLabel={
            visible.length === rows.length
              ? `${formatCount(rows.length)} ${rows.length === 1 ? 'match' : 'matches'}`
              : `${formatCount(visible.length)} of ${formatCount(rows.length)} matches`
          }
          onPageChange={setPage}
        />
      </Card>
    </section>
  )
}
