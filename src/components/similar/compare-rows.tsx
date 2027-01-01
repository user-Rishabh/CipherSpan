import { useMemo } from 'react'

import { FoundCard } from '@/components/duplicates/found-card'
import { PairCard } from '@/components/similar/pair-card'
import { ConfirmButton } from '@/components/ui/confirm-button'
import type { ImageItem, SimilarSet } from '@/core/similarity/similarity-types'
import { useScannerState } from '@/hooks/use-local-scanner'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { formatCount } from '@/lib/format'
import type { FoundRow } from '@/lib/found-list'
import { describePair, groupByMain, listPairs } from '@/lib/similar-list'

type CompareType = Exclude<FoundRow['type'], 'exact'>

const REASONS: Record<CompareType, string> = {
  similar: 'Looks like the same picture several times',
  possible: "Some parts look alike. CipherSpan can't tell if they belong together.",
}

interface RowProps {
  set: SimilarSet
  type: CompareType
  expanded: boolean
  onToggle: () => void
}

/** Pictures that look alike, as one line of the list. */
function SimilarRow({ set, type, expanded, onToggle }: RowProps) {
  const { decisions, decide, deleteSimilarImage, canDelete } = useSimilarImages()
  const rootName = useScannerState(({ root }) => root?.name ?? '')
  const pairs = listPairs([set], decisions)
  const [first] = pairs

  function getReason(): string {
    if (pairs.every(({ decision }) => decision !== null)) return 'You have looked at this'
    return pairs.length === 1 && first ? describePair(first).summary : REASONS[type]
  }

  return (
    <FoundCard
      file={set.main.files[0]}
      type={type}
      summary={`My Computer, ${formatCount(pairs.length + 1)} pictures`}
      reason={getReason()}
      expanded={expanded}
      onToggle={onToggle}
    >
      <p className="px-5 pt-4 text-sm text-muted-foreground">
        These are not the same file, so CipherSpan never selects them automatically. You can
        inspect them and delete one copy manually if you choose.
      </p>
      <ul className="divide-y">
        {pairs.map((pair) => (
          <li key={pair.key}>
            <PairCard
              pair={pair}
              rootName={rootName}
              onDecide={decide}
              onDeleteFile={deleteSimilarImage}
              canDelete={canDelete}
            />
          </li>
        ))}
      </ul>
    </FoundCard>
  )
}

const getItemFiles = ({ files }: ImageItem) => files

/** Similar pictures for the list of results. The list doesn't know what is in them. */
export function useCompareRows(): readonly FoundRow[] {
  const { result } = useSimilarImages()
  return useMemo(() => {
    if (!result) return []
    const toRow =
      (type: CompareType) =>
      (set: SimilarSet): FoundRow => ({
        key: `${type}:${set.main.sha256}`,
        source: 'local',
        type,
        files: [set.main, ...set.matches.map(({ item }) => item)].flatMap(getItemFiles),
        render: (expanded, onToggle) => (
          <SimilarRow set={set} type={type} expanded={expanded} onToggle={onToggle} />
        ),
      })
    return [
      ...result.sets.map(toRow('similar')),
      ...groupByMain(result.unverified).map(toRow('possible')),
    ]
  }, [result])
}

/** Lets the user delete what is remembered about pictures. */
export function SavedPictureData() {
  const { deleteSaved, isPersistent } = useSimilarImages()
  return (
    <section>
      <h3 className="font-medium">Similar pictures</h3>
      <p className="mt-1 max-w-prose leading-relaxed text-muted-foreground">
        CipherSpan saves a few numbers about how each picture looks, and what you decide. No
        pictures and no file names are saved for this.
      </p>
      {!isPersistent && (
        <p role="alert" className="mt-2 text-destructive">
          This browser didn't save your latest choices.
        </p>
      )}
      <div className="mt-4">
        <ConfirmButton
          label="Delete What Is Saved"
          confirmLabel="Confirm Delete What Is Saved"
          onConfirm={deleteSaved}
        />
      </div>
    </section>
  )
}
