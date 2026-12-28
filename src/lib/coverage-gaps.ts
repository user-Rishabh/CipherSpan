import type { DriveCoverage } from '@/lib/drive-coverage'
import { formatCount } from '@/lib/format'
import type { LocalCoverage } from '@/lib/local-coverage'
import type { FileSourceKind } from '@/types'

/** What a result says nothing about, in one of the two places. */
export interface CoverageGap {
  source: FileSourceKind
  compared: number
  uncompared: number
  isUnfinished: boolean
  /** Whether folders are among what was not compared. */
  hasFolders: boolean
}

export function listCoverageGaps(
  local: LocalCoverage | null,
  drive: DriveCoverage | null,
): readonly CoverageGap[] {
  const gaps: CoverageGap[] = []
  if (local && !local.isComplete) {
    const { compared, uncompared, isUnfinished, unlisted } = local
    gaps.push({ source: 'local', compared, uncompared, isUnfinished, hasFolders: unlisted > 0 })
  }
  if (drive && !drive.isComplete) {
    const { compared, uncompared } = drive
    const isUnfinished = uncompared === 0
    gaps.push({ source: 'google-drive', compared, uncompared, isUnfinished, hasFolders: false })
  }
  return gaps
}

const PLACES: Record<FileSourceKind, string> = {
  local: 'on this computer',
  'google-drive': 'in Google Drive',
}

function describeGap({ source, compared, uncompared, isUnfinished, hasFolders }: CoverageGap) {
  const place = PLACES[source]
  const known =
    compared === 0
      ? `No file ${place} was compared`
      : `${formatCount(compared)} ${compared === 1 ? 'file' : 'files'} ${place} ${compared === 1 ? 'was' : 'were'} compared`
  if (uncompared === 0) return `${known}, and the scan stopped early.`

  const one = hasFolders ? 'file or folder' : 'file'
  const many = hasFolders ? 'files or folders' : 'files'
  const rest = `${formatCount(uncompared)} ${uncompared === 1 ? one : many}`
  if (!isUnfinished) return `${known}. ${rest} couldn't be compared.`
  return `${known}. The check stopped early, so ${rest} ${uncompared === 1 ? "wasn't" : "weren't"} compared.`
}

/** Says how much is known, and that nothing is known about the rest. */
export function describeGaps(gaps: readonly CoverageGap[]): string {
  return [...gaps.map(describeGap), 'There may still be copies.'].join(' ')
}
