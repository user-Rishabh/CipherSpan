import type { DriveCoverage } from '@/lib/drive-coverage'
import { formatCount } from '@/lib/format'
import type { LocalCoverage } from '@/lib/local-coverage'
import type { FileSourceKind } from '@/types'

/** What a result says nothing about, in one of the two places. */
export interface CoverageGap {
  source: FileSourceKind
  compared: number
  uncompared: number
  /** False if there is no comparison at all yet. */
  isCompared: boolean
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
    gaps.push({
      source: 'local',
      compared,
      uncompared,
      isCompared: true,
      isUnfinished,
      hasFolders: unlisted > 0,
    })
  }
  if (drive && !drive.isComplete) {
    const { compared, uncompared, isCompared, isUnfinished } = drive
    gaps.push({
      source: 'google-drive',
      compared,
      uncompared,
      isCompared,
      isUnfinished,
      hasFolders: false,
    })
  }
  return gaps
}

/** Drive files are only listed. If that stops early, the files found by then can be compared. */
function describeDriveGap({ compared, uncompared, isCompared, isUnfinished }: CoverageGap) {
  const filesOf = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`
  if (!isCompared) {
    const found =
      uncompared > 0
        ? ` ${filesOf(uncompared)} found by then ${uncompared === 1 ? 'is' : 'are'} still unverified.`
        : ''
    return isUnfinished
      ? `Your files in Google Drive haven't been compared, because the scan stopped early.${found}`
      : `Your files in Google Drive haven't been compared yet.`
  }
  return [
    compared === 0
      ? 'No file in Google Drive was compared.'
      : `${filesOf(compared)} in Google Drive ${compared === 1 ? 'was' : 'were'} compared.`,
    uncompared > 0 && `${filesOf(uncompared)} couldn't be compared.`,
    isUnfinished && "The scan stopped early, so other files in Google Drive haven't been checked.",
  ]
    .filter(Boolean)
    .join(' ')
}

function describeLocalGap({ compared, uncompared, isUnfinished, hasFolders }: CoverageGap) {
  const known =
    compared === 0
      ? `No file on this computer was compared`
      : `${formatCount(compared)} ${compared === 1 ? 'file' : 'files'} on this computer ${compared === 1 ? 'was' : 'were'} compared`
  if (uncompared === 0) return `${known}, and the scan stopped early.`

  const one = hasFolders ? 'file or folder' : 'file'
  const many = hasFolders ? 'files or folders' : 'files'
  const rest = `${formatCount(uncompared)} ${uncompared === 1 ? one : many}`
  if (!isUnfinished) return `${known}. ${rest} couldn't be compared.`
  return `${known}. The check stopped early, so ${rest} ${uncompared === 1 ? "wasn't" : "weren't"} compared.`
}

/** Says how much is known, and that nothing is known about the rest. */
export function describeGaps(gaps: readonly CoverageGap[]): string {
  const sentences = gaps.map((gap) =>
    gap.source === 'local' ? describeLocalGap(gap) : describeDriveGap(gap),
  )
  return [...sentences, 'There may still be copies.'].join(' ')
}
