import { SIMILAR_LIKENESS } from '@/core/similarity/image-matcher'
import {
  getPairKey,
  type ImageItem,
  type ImageMatch,
  type PairDecision,
  type PairDecisions,
  type SimilarImagesResult,
  type SimilarSet,
  type UnverifiedPair,
} from '@/core/similarity/similarity-types'
import type { ImageComparison } from '@/core/similarity/image-types'

/** Leaves out what has been removed since, and sets of which only one picture is left. */
export function withoutDeletedFiles(
  result: SimilarImagesResult,
  deletedIds: ReadonlySet<string>,
): SimilarImagesResult {
  if (deletedIds.size === 0) return result
  const keep = (item: ImageItem): ImageItem | null => {
    const [first, ...rest] = item.files.filter(({ id }) => !deletedIds.has(id))
    return first ? { ...item, files: [first, ...rest] } : null
  }
  const keepMatch = (match: ImageMatch): ImageMatch[] => {
    const item = keep(match.item)
    return item ? [{ ...match, item }] : []
  }
  return {
    ...result,
    sets: result.sets.flatMap((set): SimilarSet[] => {
      const main = keep(set.main)
      const matches = set.matches.flatMap(keepMatch)
      return main && matches.length > 0 ? [{ main, matches }] : []
    }),
    unverified: result.unverified.flatMap((pair): UnverifiedPair[] => {
      const main = keep(pair.main)
      return main ? keepMatch(pair).map((match) => ({ main, ...match })) : []
    }),
    skipped: result.skipped.filter(({ file }) => !deletedIds.has(file.id)),
  }
}

export interface SimilarPair extends ImageMatch {
  key: string
  main: ImageItem
  decision: PairDecision | null
}

/** Puts the pairs in doubt of one picture together. */
export function groupByMain(pairs: readonly UnverifiedPair[]): readonly SimilarSet[] {
  const groups = new Map<string, { main: ImageItem; matches: ImageMatch[] }>()
  for (const { main, item, comparison } of pairs) {
    const group = groups.get(main.sha256) ?? { main, matches: [] }
    group.matches.push({ item, comparison })
    groups.set(main.sha256, group)
  }
  return [...groups.values()]
}

/** All pairs as one list, with the pairs of a set after each other. */
export function listPairs(
  sets: readonly (SimilarSet | UnverifiedPair)[],
  decisions: PairDecisions,
): readonly SimilarPair[] {
  return sets
    .flatMap((entry) =>
      'matches' in entry ? entry.matches.map((match) => ({ main: entry.main, ...match })) : [entry],
    )
    .map((pair) => {
      const key = getPairKey(pair.main, pair.item)
      return { ...pair, key, decision: decisions.get(key) ?? null }
    })
}

/** Never 100, because that would sound like an exact copy, which this can't tell. */
export function getPercent({ likeness }: ImageComparison): number {
  return Math.min(99, Math.round(likeness * 100))
}

export interface PairDescription {
  /** What the two have in common, in one sentence. */
  summary: string
  /** What is different between them. Never empty, because the files are not the same. */
  differences: readonly string[]
}

export const FORMAT_LABELS = { jpeg: 'JPG', png: 'PNG', webp: 'WebP' } as const

const SMALL_AREA = 0.02
const percentFormat = new Intl.NumberFormat(undefined, { style: 'percent' })

function getPlace({ x, y, width, height }: NonNullable<ImageComparison['changedRegion']>): string {
  const pick = (middle: number, names: readonly [string, string, string]) =>
    middle < 1 / 3 ? names[0] : middle > 2 / 3 ? names[2] : names[1]
  const row = pick(y + height / 2, ['top', '', 'bottom'])
  const column = pick(x + width / 2, ['left', '', 'right'])
  if (width > 0.7 && height > 0.7) return 'in several places'
  if (width > 0.7) return row ? `along the ${row}` : 'across the middle'
  if (height > 0.7) return column ? `along the ${column} side` : 'down the middle'
  if (!row && !column) return 'in the middle'
  return `at the ${[row, column].filter(Boolean).join(' ')}`
}

/** Explains a match. A percentage alone would not say what the user has to look for. */
export function describePair({ main, item, comparison }: SimilarPair): PairDescription {
  const { crop, changedArea, changedRegion, brightness, colour } = comparison
  const [a, b] = [main.fingerprint, item.fingerprint]
  const [fileA, fileB] = [main.files[0], item.files[0]]
  const hasEdit = changedArea >= SMALL_AREA && changedRegion !== null
  const isOtherColour = colour > 0.06
  const isOtherSize = a.width !== b.width || a.height !== b.height
  const isOtherShape = !crop && Math.abs(Math.log(a.width / a.height / (b.width / b.height))) > 0.03

  const differences = [
    crop &&
      (crop.of === 'first'
        ? 'The second shows only a part of the first'
        : 'The first shows only a part of the second'),
    hasEdit &&
      `About ${percentFormat.format(Math.max(0.01, changedArea))} of the picture looks different, ${getPlace(changedRegion)}`,
    isOtherColour && 'The colours are different',
    Math.abs(brightness) > 0.04 && `The second is ${brightness > 0 ? 'brighter' : 'darker'}`,
    isOtherShape && 'One is stretched, so the shape is different',
    isOtherSize &&
      `Different size in pixels: ${a.width} × ${a.height} and ${b.width} × ${b.height}`,
    a.format !== b.format &&
      `Different format: ${FORMAT_LABELS[a.format]} and ${FORMAT_LABELS[b.format]}`,
  ].filter((difference) => typeof difference === 'string')

  const isSameLook = !crop && !hasEdit && !isOtherColour
  return {
    summary: getSummary({
      likeness: comparison.likeness,
      isSameLook,
      isCropped: crop !== null,
      isOtherSize,
    }),
    differences:
      differences.length > 0
        ? differences
        : [
            fileA.sizeBytes === fileB.sizeBytes
              ? 'The files are not the same inside, although the pictures look alike'
              : 'Saved with a different quality, or with different details about the photo',
          ],
  }
}

interface SummaryFacts {
  likeness: number
  isSameLook: boolean
  isCropped: boolean
  isOtherSize: boolean
}

function getSummary({ likeness, isSameLook, isCropped, isOtherSize }: SummaryFacts): string {
  if (likeness < SIMILAR_LIKENESS) {
    return "Some parts look alike. CipherSpan can't tell if they belong together."
  }
  if (isCropped) return 'Looks like the same picture, cut to a smaller part.'
  if (!isSameLook) return 'Looks like the same picture, with changes.'
  return isOtherSize
    ? 'Looks like the same picture in another size.'
    : 'Looks like the same picture, saved again.'
}
