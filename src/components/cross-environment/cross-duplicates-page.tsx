import { LoaderCircle } from 'lucide-react'

import { CrossRequirements } from '@/components/cross-environment/cross-requirements'
import { CrossResults } from '@/components/cross-environment/cross-results'
import { PageHeader } from '@/components/layout/page-header'
import { CategoryTabs } from '@/components/duplicates/category-tabs'
import { SectionTabs } from '@/components/layout/section-tabs'
import { Card } from '@/components/ui/card'
import { useCrossMatches } from '@/hooks/use-cross-matches'

export function CrossDuplicatesPage() {
  const matches = useCrossMatches()
  const { state } = matches

  return (
    <>
      <PageHeader
        title="Duplicates"
        documentTitle="Compare Local & Drive"
        description="Files that you have both on this computer and in Google Drive."
      />
      <CategoryTabs />
      <SectionTabs section="duplicates" />
      <div className="mt-8 space-y-8">
        {state.status === 'completed' ? (
          <CrossResults result={state.result} matches={matches} />
        ) : state.status === 'matching' ? (
          <Card>
            <p
              role="status"
              className="flex items-center justify-center gap-2.5 px-6 py-16 text-sm"
            >
              <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
              Comparing files
            </p>
          </Card>
        ) : (
          <CrossRequirements matches={matches} />
        )}
      </div>
    </>
  )
}
