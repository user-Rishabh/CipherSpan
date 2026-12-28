import { calculateStagingTotals } from '@/core/staging/staging-calculator'
import { getPlanProgress } from '@/lib/journey'
import type { FileNode, FileSourceKind, StagingSession } from '@/types'

/** What is known about one storage source. Null always means "not known", never zero. */
export interface SourceFacts {
  kind: FileSourceKind
  filesListed: number | null
  bytesListed: number | null
  duplicateGroups: number | null
  /** Files beyond the one that would be kept in each group. */
  extraCopies: number | null
  redundantBytes: number | null
  reviewedGroups: number | null
  stagedBytes: number | null
  /** Groups for which the user has not finished choosing. */
  openGroups: number | null
  /** Copies the user has marked, and that a cleanup could still remove. */
  copiesToRemove: number | null
  /** When the duplicates were found, if they come from a plan saved on an earlier visit. */
  savedPlanDate: string | null
  /** Files may have copies that couldn't be found, so "no duplicates" would claim too much. */
  isIncomplete?: boolean
  /** The scan ended early, and only a new one can lead to a result. */
  wasStopped?: boolean
}

interface SourceInput {
  kind: FileSourceKind
  /** Null until a scan on this visit has finished. */
  files: readonly FileNode[] | null
  wasStopped?: boolean
  detection: {
    scanId: string
    groupCount: number
    extraCopies: number
    redundantBytes: number
    isIncomplete?: boolean
  } | null
  session: StagingSession | null
  /** Files that a cleanup has removed since. They are no longer extra copies. */
  removedIds: ReadonlySet<string>
}

/** Prefers results of this visit. A saved plan fills in only if there are none. */
export function getSourceFacts({
  kind,
  files,
  wasStopped,
  detection,
  session,
  removedIds,
}: SourceInput): SourceFacts {
  const isCurrentPlan = detection !== null && session?.scanId === detection.scanId
  // Results of a new scan must not be mixed with the plan of an older one.
  const plan = session && (isCurrentPlan || (detection === null && files === null)) ? session : null
  const totals = plan && calculateStagingTotals(plan)
  const removedBytes = (plan?.groups ?? []).reduce(
    (total, group) =>
      total + group.files.filter(({ id }) => removedIds.has(id)).length * group.sizeBytes,
    0,
  )
  const planFiles = (plan?.groups ?? []).flatMap((group) => group.files)
  const removedCount = planFiles.filter(({ id }) => removedIds.has(id)).length
  const extraCopies = detection?.extraCopies ?? (plan && planFiles.length - plan.groups.length)
  const progress = plan && getPlanProgress(kind, plan, removedIds)
  const withoutRemoved = (bytes: number | undefined) =>
    bytes === undefined ? null : Math.max(0, bytes - removedBytes)
  return {
    kind,
    filesListed: files?.length ?? null,
    bytesListed: files?.reduce((total, { sizeBytes }) => total + (sizeBytes ?? 0), 0) ?? null,
    duplicateGroups: detection?.groupCount ?? totals?.groups ?? null,
    extraCopies: extraCopies === null ? null : Math.max(0, extraCopies - removedCount),
    redundantBytes: withoutRemoved(detection?.redundantBytes ?? totals?.potentialBytes),
    reviewedGroups: totals?.reviewedGroups ?? null,
    stagedBytes: withoutRemoved(totals?.stagedBytes),
    openGroups: progress?.openGroups ?? detection?.groupCount ?? null,
    copiesToRemove: progress?.copiesToRemove ?? null,
    savedPlanDate: plan && !isCurrentPlan ? plan.detectedAt : null,
    isIncomplete: detection?.isIncomplete,
    wasStopped,
  }
}

/** Adds what is known. Null if nothing is. */
export function sumKnown(values: readonly (number | null)[]): number | null {
  const known = values.filter((value) => value !== null)
  return known.length === 0 ? null : known.reduce((total, value) => total + value, 0)
}

const CATEGORIES: readonly { label: string; extensions: ReadonlySet<string> }[] = [
  {
    label: 'Images',
    extensions: toSet(
      'jpg jpeg png gif webp heic heif avif bmp tif tiff svg raw cr2 nef arw dng psd',
    ),
  },
  { label: 'Video', extensions: toSet('mp4 mov mkv avi webm wmv m4v mpg mpeg 3gp') },
  { label: 'Audio', extensions: toSet('mp3 wav flac aac m4a ogg opus wma aiff') },
  {
    label: 'Documents',
    extensions: toSet(
      'pdf doc docx xls xlsx ppt pptx odt ods odp txt rtf md csv epub pages numbers key',
    ),
  },
  {
    label: 'Archives and installers',
    extensions: toSet('zip rar 7z tar gz bz2 xz iso dmg exe msi apk'),
  },
]
const OTHER = 'Other'

function toSet(extensions: string): ReadonlySet<string> {
  return new Set(extensions.split(' '))
}

export interface TypeShare {
  label: string
  files: number
  bytes: number
}

/** Storage by kind of file, largest first, with everything unrecognized at the end. */
export function getStorageByType(files: readonly FileNode[]): readonly TypeShare[] {
  const shares = new Map<string, TypeShare>()
  for (const { extension, sizeBytes } of files) {
    // Google Docs and the like report no size, so they say nothing about storage.
    if (sizeBytes === null) continue
    const label =
      CATEGORIES.find(({ extensions }) => extension !== null && extensions.has(extension))?.label ??
      OTHER
    const share = shares.get(label) ?? { label, files: 0, bytes: 0 }
    share.files += 1
    share.bytes += sizeBytes
    shares.set(label, share)
  }
  return [...shares.values()].sort(
    (a, b) => Number(a.label === OTHER) - Number(b.label === OTHER) || b.bytes - a.bytes,
  )
}
