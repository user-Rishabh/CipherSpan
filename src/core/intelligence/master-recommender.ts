import { getGroupChecks } from '@/core/deduplication/fingerprint'
import { MY_DRIVE, SHARED_WITH_ME } from '@/core/drive/drive-index'
import { assessLocation, assessName } from '@/core/intelligence/evidence-rules'
import type {
  CandidateAssessment,
  Evidence,
  EvidenceCategory,
  MasterRecommendation,
  RecommendationConfidence,
  StagingFile,
  StagingGroup,
} from '@/types'

/** Some file systems round times to two seconds. */
const DATE_TOLERANCE_MS = 2_000

const CATEGORIES: readonly EvidenceCategory[] = ['name', 'location', 'date']

/** Lowest lead over the next best file for each level. */
const HIGH_LEAD = 4
const MEDIUM_LEAD = 2

const LOWERED: Record<RecommendationConfidence, RecommendationConfidence> = {
  high: 'medium',
  medium: 'low',
  low: 'low',
  none: 'none',
}

/**
 * Suggests which copy to keep, from names, folders and dates. Content, size and
 * hash are the same for every copy, so they are a condition and not a score.
 * Returns null when the group is not verified and must not be advised on.
 */
export function recommendMaster(
  group: Pick<StagingGroup, 'files' | 'sha256' | 'fingerprint' | 'sizeBytes' | 'verification'>,
): MasterRecommendation | null {
  const { files, verification } = group
  if (verification !== 'verified' || !getGroupChecks(group).isIdentical) return null

  const times = files.map((file) => (file.modifiedAt ? Date.parse(file.modifiedAt) : Number.NaN))
  const earliestId = findEarliest(files, times)
  const assessments = files.map((file) => assess(file, earliestId))
  const candidates = assessments.toSorted((a, b) => b.score - a.score)
  const [best, second] = candidates
  if (!best || !second) return null

  const missingDates = times.filter((time) => Number.isNaN(time)).length
  const cautions: string[] = []
  if (missingDates > 0) {
    cautions.push(
      `The modified date is missing for ${count(missingDates, 'copy', 'copies')}, so dates were not compared.`,
    )
  }
  if (new Set(files.map((file) => file.sourceKind)).size > 1) {
    cautions.push(
      "The copies are in different places. This suggestion doesn't take that into account.",
    )
  }

  const foreign = files.filter((file) => file.drive?.ownedByMe === false).length
  if (foreign > 0) {
    cautions.push(
      `${count(foreign, 'copy belongs', 'copies belong')} to someone else, who can change it or stop sharing it. It doesn't use your storage.`,
    )
  }

  const lead = best.score - second.score
  if (lead === 0) {
    const tied = candidates.filter(({ score }) => score === best.score).length
    return {
      engineVersion: 1,
      fileId: null,
      confidence: 'none',
      reasons: [
        tied === files.length
          ? 'Names, folders and dates give no reason to prefer one copy over another.'
          : `${count(tied, 'copy', 'copies')} are equally suitable, so the choice is yours.`,
      ],
      cautions,
      candidates,
    }
  }

  const others = candidates.slice(1)
  const conflicts = findConflicts(best, others)
  const hasDoubt = conflicts.length > 0
  const confidence = getConfidence(lead)
  return {
    engineVersion: 1,
    fileId: best.fileId,
    confidence: hasDoubt ? LOWERED[confidence] : confidence,
    reasons: explain(best, others),
    cautions: [...conflicts, ...cautions],
    candidates,
  }
}

function assess(file: StagingFile, earliestId: string | null): CandidateAssessment {
  const date: Evidence | null =
    file.id === earliestId
      ? { category: 'date', points: 1, description: 'It has the earliest modified date' }
      : null
  const evidence = [assessName(file.name), assessLocation(getUserPath(file)), date].filter(
    (item) => item !== null,
  )
  return {
    fileId: file.id,
    score: evidence.reduce((total, { points }) => total + points, 0),
    evidence,
  }
}

/** Leaves out the top level of Google Drive, which the user did not choose or name. */
function getUserPath({ sourceKind, relativePath, name }: StagingFile): string {
  if (sourceKind !== 'google-drive') return relativePath
  const folders = relativePath.slice(0, -name.length)
  const root = [MY_DRIVE, SHARED_WITH_ME].find((label) => folders.startsWith(`${label}/`))
  // Names in Drive may contain "/", so the name itself must not count as a folder.
  return `${root ? folders.slice(root.length + 1) : folders}file`
}

/** The one file that is clearly older than all others. Needs a date for every file. */
function findEarliest(files: readonly StagingFile[], times: readonly number[]): string | null {
  if (times.some((time) => Number.isNaN(time))) return null
  const earliest = times.reduce((lowest, time) => Math.min(lowest, time), Infinity)
  const near = files.filter((_, index) => (times[index] ?? 0) - earliest <= DATE_TOLERANCE_MS)
  return near.length === 1 ? (near[0]?.id ?? null) : null
}

function getConfidence(lead: number): RecommendationConfidence {
  if (lead >= HIGH_LEAD) return 'high'
  return lead >= MEDIUM_LEAD ? 'medium' : 'low'
}

function getPoints({ evidence }: CandidateAssessment, category: EvidenceCategory): number {
  return evidence.find((item) => item.category === category)?.points ?? 0
}

/** Only evidence that sets the best file apart from another copy counts as a reason. */
function explain(
  best: CandidateAssessment,
  others: readonly CandidateAssessment[],
): readonly string[] {
  return CATEGORIES.flatMap((category) => {
    const points = getPoints(best, category)
    const worse = others.filter((other) => getPoints(other, category) < points)
    if (worse.length === 0) return []

    const own = best.evidence.find((item) => item.category === category)
    const reasons = own && own.points > 0 ? [`${own.description}.`] : []
    const flagged = worse.filter((other) => getPoints(other, category) < 0).length
    if (flagged > 0) {
      const subject = flagged === 1 ? 'Another copy has' : `${flagged} other copies have`
      reasons.push(
        category === 'name'
          ? `${subject} a less suitable name.`
          : `${subject} a less suitable folder.`,
      )
    }
    return reasons
  })
}

/** Evidence that points away from the best file: another copy does better somewhere. */
function findConflicts(
  best: CandidateAssessment,
  others: readonly CandidateAssessment[],
): readonly string[] {
  return CATEGORIES.flatMap((category) => {
    const points = getPoints(best, category)
    if (!others.some((other) => getPoints(other, category) > points)) return []

    const weakness = best.evidence.find((item) => item.category === category && item.points < 0)
    if (weakness) return [`${weakness.description}, and another copy does better here.`]
    return [
      category === 'date'
        ? 'Another copy has an earlier modified date.'
        : 'Another copy is in a more clearly named folder.',
    ]
  })
}

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`
}
