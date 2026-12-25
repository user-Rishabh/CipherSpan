import { FileSearch, Lightbulb } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { AdviceRow } from '@/components/intelligence/advice-row'
import { ScoringRules } from '@/components/intelligence/scoring-rules'
import { PageHeader } from '@/components/layout/page-header'
import { StatList } from '@/components/scanner/stat-list'
import { TablePagination } from '@/components/scanner/table-pagination'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Select } from '@/components/ui/select'
import { crossStaging, driveStaging, useStaging } from '@/hooks/use-staging'
import { formatCount } from '@/lib/format'
import { listAdvice, type Advice } from '@/lib/intelligence'
import { ROUTES } from '@/lib/routes'
import type { RecommendationConfidence } from '@/types'

const PAGE_SIZE = 10

type Filter = RecommendationConfidence | 'all'

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'Any confidence' },
  { value: 'high', label: 'High confidence' },
  { value: 'medium', label: 'Medium confidence' },
  { value: 'low', label: 'Low confidence' },
  { value: 'none', label: 'No copy stands out' },
]

function AdviceList({ advice }: { advice: readonly Advice[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(0)
  const visible = advice.filter(
    ({ recommendation }) => filter === 'all' || recommendation.confidence === filter,
  )
  const start = page * PAGE_SIZE

  return (
    <section aria-labelledby="advice-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="advice-heading" className="font-semibold">
          Suggestions
        </h2>
        <Select
          value={filter}
          options={FILTERS}
          label="Filter by confidence"
          className="w-52"
          onChange={(value) => {
            setFilter(value)
            setPage(0)
          }}
        />
      </div>
      <Card className="mt-3">
        {visible.length === 0 ? (
          <EmptyState
            icon={FileSearch}
            title="No matching suggestions"
            description="Choose another level of confidence."
          />
        ) : (
          <ul className="divide-y">
            {visible.slice(start, start + PAGE_SIZE).map((item) => (
              <AdviceRow key={item.group.id} advice={item} />
            ))}
          </ul>
        )}
        <TablePagination
          label="Suggestion pages"
          page={page}
          pageSize={PAGE_SIZE}
          total={visible.length}
          totalLabel={`${formatCount(visible.length)} ${visible.length === 1 ? 'group' : 'groups'}`}
          onPageChange={setPage}
        />
      </Card>
    </section>
  )
}

export function IntelligencePage() {
  const { session: local, isLoaded: isLocalLoaded } = useStaging()
  const { session: drive, isLoaded: isDriveLoaded } = useStaging(driveStaging)
  const { session: cross, isLoaded: isCrossLoaded } = useStaging(crossStaging)
  const advice = useMemo(
    () =>
      listAdvice([
        { source: 'local', session: local },
        { source: 'google-drive', session: drive },
        { source: 'cross', session: cross },
      ]),
    [local, drive, cross],
  )
  const count = (matches: (item: Advice) => boolean) => formatCount(advice.filter(matches).length)

  return (
    <>
      <PageHeader
        title="Master Intelligence"
        description="Which copy to keep in each group of duplicates, and why. These are suggestions: you make the choice in Staging & Review."
      />
      <div className="mt-8 space-y-8">
        {advice.length > 0 && (
          <Card className="p-5">
            <StatList
              stats={[
                {
                  label: 'High confidence',
                  value: count(({ recommendation }) => recommendation.confidence === 'high'),
                },
                {
                  label: 'Medium confidence',
                  value: count(({ recommendation }) => recommendation.confidence === 'medium'),
                },
                {
                  label: 'Low confidence',
                  value: count(({ recommendation }) => recommendation.confidence === 'low'),
                },
                {
                  label: 'No copy stands out',
                  value: count(({ recommendation }) => recommendation.confidence === 'none'),
                },
                { label: 'You followed', value: count(({ outcome }) => outcome === 'followed') },
                {
                  label: 'You chose differently',
                  value: count(({ outcome }) => outcome === 'overruled'),
                },
              ]}
            />
          </Card>
        )}
        {advice.length > 0 && <AdviceList advice={advice} />}
        {advice.length === 0 && isLocalLoaded && isDriveLoaded && isCrossLoaded && (
          <Card>
            <EmptyState
              icon={Lightbulb}
              title="No suggestions yet"
              description="Find duplicates in a folder or in Google Drive. Each group then gets a suggestion with its reasons."
              action={
                <Button asChild variant="outline">
                  <Link to={ROUTES.duplicates}>Go to Duplicate Groups</Link>
                </Button>
              }
            />
          </Card>
        )}
        <ScoringRules />
      </div>
    </>
  )
}
