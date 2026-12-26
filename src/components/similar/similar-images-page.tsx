import { CircleCheck, Info } from 'lucide-react'
import { Link } from 'react-router'

import { PairList } from '@/components/similar/pair-list'
import { ResultTools } from '@/components/similar/result-tools'
import { SimilarFrame } from '@/components/similar/similar-frame'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import type { SimilarImagesResult } from '@/core/similarity/similarity-types'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

function Result({ result }: { result: SimilarImagesResult }) {
  const { sets, unverified, skipped, imagesCompared } = result
  const pairs = sets.reduce((sum, { matches }) => sum + matches.length, 0)
  const elsewhere = unverified.length + skipped.length

  return (
    <>
      <Card className="p-5 sm:p-6">
        <h2 role="status" className="text-xl font-semibold tracking-[-0.015em]">
          {pairs === 0
            ? 'No similar images found'
            : `${formatCount(pairs)} ${pairs === 1 ? 'pair' : 'pairs'} of similar images found`}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {formatCount(imagesCompared)} {imagesCompared === 1 ? 'picture was' : 'pictures were'}{' '}
          compared.
          {elsewhere > 0 && (
            <>
              {' '}
              <Link
                to={ROUTES.unverified}
                className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                See {formatCount(elsewhere)} unverified
              </Link>
            </>
          )}
        </p>
        <p role="note" className="mt-4 flex gap-2.5 border-t pt-4 text-sm leading-relaxed">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          Similar does not mean the same. These pictures are only shown for you to compare. They are
          never selected for removal, and you can't delete them here.
        </p>
      </Card>
      {pairs > 0 ? (
        <PairList title="Similar images" entries={sets} />
      ) : (
        <Card>
          <EmptyState
            icon={CircleCheck}
            title="All pictures look different"
            description="Exact copies are listed under Exact Duplicates."
          />
        </Card>
      )}
      <ResultTools />
    </>
  )
}

export function SimilarImagesPage() {
  return (
    <SimilarFrame description="Pictures on this computer that look alike, although the files are not the same.">
      {(result) => <Result result={result} />}
    </SimilarFrame>
  )
}
