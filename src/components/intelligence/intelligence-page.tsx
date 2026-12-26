import { FileSearch, Lightbulb } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { AdviceRow } from '@/components/intelligence/advice-row'
import { ScoringRules } from '@/components/intelligence/scoring-rules'
import { PageHeader } from '@/components/layout/page-header'
import { SectionTabs } from '@/components/layout/section-tabs'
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
  { value: 'all', label: 'All suggestions' },
  { value: 'high', label: 'Strong suggestions' },
  { value: 'medium', label: 'Good suggestions' },
  { value: 'low', label: 'Weak suggestions' },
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
          Best copy of each file
        </h2>
        <Select
          value={filter}
          options={FILTERS}
          label="Filter suggestions"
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
            description="Choose another filter."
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
          totalLabel={`${formatCount(visible.length)} ${visible.length === 1 ? 'suggestion' : 'suggestions'}`}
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
        title="Review Files"
        documentTitle="Best Copy Recommendations"
        description="The best copy to keep of each file, and why. These are only suggestions. You make the choice."
      />
      <SectionTabs section="review" />
      <div className="mt-8 space-y-8">
        {advice.length > 0 && (
          <Card className="p-5">
            <StatList
              stats={[
                {
                  label: 'Suggestions',
                  value: count(({ recommendation }) => recommendation.confidence !== 'none'),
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
              description="Find duplicate files first. CipherSpan then suggests which copy to keep, and tells you why."
              action={
                <Button asChild variant="outline">
                  <Link to={ROUTES.duplicates}>See Duplicates</Link>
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
