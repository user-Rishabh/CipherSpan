import { FileThumbnail } from '@/components/review/file-thumbnail'
import { CompareButton } from '@/components/similar/compare-dialog'
import { DeleteSimilarButton } from '@/components/similar/delete-similar-dialog'
import { PictureDetails } from '@/components/similar/picture-details'
import { DECISION_LABELS } from '@/components/similar/similar-labels'
import { Button } from '@/components/ui/button'
import type { DeleteSimilarOutcome } from '@/core/similarity/delete-similar-file'
import type { ImageItem, PairDecision } from '@/core/similarity/similarity-types'
import { describePair, getPercent, type SimilarPair } from '@/lib/similar-list'
import type { FileNode } from '@/types'

interface PairCardProps {
  pair: SimilarPair
  rootName: string
  onDecide: (first: ImageItem, second: ImageItem, decision: PairDecision | null) => void
  onDeleteFile?: (file: FileNode, other: FileNode) => Promise<DeleteSimilarOutcome>
  canDelete?: boolean
}

/** Two pictures side by side, with what is alike and what is not. */
export function PairCard({
  pair,
  rootName,
  onDecide,
  onDeleteFile,
  canDelete = false,
}: PairCardProps) {
  const { main, item, comparison, decision } = pair
  const { summary, differences } = describePair(pair)
  const sides = [
    { picture: main, other: item },
    { picture: item, other: main },
  ]

  return (
    <article className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
      {sides.map(({ picture, other }) => (
        <div key={picture.sha256} className="min-w-0">
          <FileThumbnail
            file={picture.files[0]}
            className="h-44 w-full [&_img]:object-contain [&_svg]:size-8"
          />
          <PictureDetails item={picture} rootName={rootName} />
          {canDelete && onDeleteFile && (
            <DeleteSimilarButton
              file={picture.files[0]}
              other={other.files[0]}
              onDelete={onDeleteFile}
            />
          )}
        </div>
      ))}
      <div className="flex min-w-0 flex-col text-sm">
        <p className="text-2xl font-semibold tracking-tight tabular-nums">
          {getPercent(comparison)}% alike
        </p>
        <h4 className="mt-1 font-medium">{summary}</h4>
        <p className="mt-4 text-muted-foreground">What is different</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          {differences.map((difference) => (
            <li key={difference}>{difference}</li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-2 lg:mt-auto lg:pt-5">
          <CompareButton pair={pair} rootName={rootName} />
          {decision ? (
            <>
              <p role="status" className="px-1 text-muted-foreground">
                {DECISION_LABELS[decision]}
              </p>
              <Button variant="ghost" onClick={() => onDecide(main, item, null)}>
                Undo
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onDecide(main, item, 'keep-both')}>
                Keep Both
              </Button>
              <Button variant="outline" onClick={() => onDecide(main, item, 'not-similar')}>
                Not Similar
              </Button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}
