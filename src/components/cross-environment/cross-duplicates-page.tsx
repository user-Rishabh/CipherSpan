import { LoaderCircle } from 'lucide-react'

import { CrossRequirements } from '@/components/cross-environment/cross-requirements'
import { CrossResults } from '@/components/cross-environment/cross-results'
import { ReadingForDrive } from '@/components/cross-environment/reading-for-drive'
import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { useCrossMatches } from '@/hooks/use-cross-matches'

export function CrossDuplicatesPage() {
  const matches = useCrossMatches()
  const { state, reading, rootName } = matches
  const { status } = reading.progress

  if (status === 'preparing' || status === 'hashing') {
    return <ReadingForDrive rootName={rootName} reading={reading} />
  }

  return (
    <>
      <PageHeader
        title="Compare Local & Drive"
        description="Files that you have both on this computer and in Google Drive."
      />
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
