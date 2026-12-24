import { CircleCheck, FileSearch } from 'lucide-react'
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react'

import { DuplicateGroupCard } from '@/components/duplicates/duplicate-group-card'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { SearchInput } from '@/components/ui/search-input'
import { Select } from '@/components/ui/select'
import { filterGroups, sortGroups, type GroupSort } from '@/lib/duplicate-list'
import { formatCount } from '@/lib/format'
import type { DuplicateGroup } from '@/types'

const PAGE_SIZE = 20
const MB = 1024 ** 2

const SORT_OPTIONS: readonly { value: GroupSort; label: string }[] = [
  { value: 'recoverable', label: 'Most recoverable' },
  { value: 'largest', label: 'Largest files' },
  { value: 'smallest', label: 'Smallest files' },
  { value: 'name-ascending', label: 'Name A to Z' },
  { value: 'name-descending', label: 'Name Z to A' },
]

const SIZE_FILTERS = {
  any: { label: 'Any size', bytes: 0 },
  '1mb': { label: '1 MB or more', bytes: MB },
  '10mb': { label: '10 MB or more', bytes: 10 * MB },
  '100mb': { label: '100 MB or more', bytes: 100 * MB },
  '1gb': { label: '1 GB or more', bytes: 1024 * MB },
}
type SizeFilter = keyof typeof SIZE_FILTERS

const SIZE_OPTIONS = (Object.keys(SIZE_FILTERS) as SizeFilter[]).map((value) => ({
  value,
  label: SIZE_FILTERS[value].label,
}))

interface DuplicateGroupsProps {
  groups: readonly DuplicateGroup[]
  rootName: string
  /** Shows one group. Google Drive groups have a card of their own. */
  renderGroup?: (group: DuplicateGroup) => ReactNode
}

export function DuplicateGroups({ groups, rootName, renderGroup }: DuplicateGroupsProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<GroupSort>('recoverable')
  const [size, setSize] = useState<SizeFilter>('any')
  const [page, setPage] = useState(0)

  const deferredQuery = useDeferredValue(query)
  const sorted = useMemo(() => sortGroups(groups, sort), [groups, sort])
  const visible = useMemo(
    () => filterGroups(sorted, deferredQuery, SIZE_FILTERS[size].bytes),
    [sorted, deferredQuery, size],
  )

  /** Any change to the list starts again from its first page. */
  function resetPage<T>(update: (value: T) => void) {
    return (value: T) => {
      update(value)
      setPage(0)
    }
  }

  if (groups.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={CircleCheck}
          title="No duplicates found"
          description="Every file that was compared has different content, so there are no extra copies to remove."
        />
      </Card>
    )
  }

  const start = page * PAGE_SIZE

  return (
    <section aria-labelledby="groups-heading">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="groups-heading" className="font-semibold">
          Duplicate groups
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <SearchInput
            value={query}
            label="Search by name or location"
            className="sm:w-64"
            onChange={resetPage(setQuery)}
          />
          <Select
            value={size}
            options={SIZE_OPTIONS}
            label="Filter by file size"
            className="sm:w-40"
            onChange={resetPage(setSize)}
          />
          <Select
            value={sort}
            options={SORT_OPTIONS}
            label="Sort groups"
            className="sm:w-44"
            onChange={resetPage(setSort)}
          />
        </div>
      </div>

      <Card className="mt-3 overflow-hidden">
        {visible.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="No matching groups"
            description="Try a shorter word or a smaller file size."
          />
        ) : (
          <ul className="divide-y">
            {visible.slice(start, start + PAGE_SIZE).map((group) => (
              <li key={group.id}>
                {renderGroup?.(group) ?? <DuplicateGroupCard group={group} rootName={rootName} />}
              </li>
            ))}
          </ul>
        )}
        <TablePagination
          label="Duplicate group pages"
          page={page}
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
  )
}
