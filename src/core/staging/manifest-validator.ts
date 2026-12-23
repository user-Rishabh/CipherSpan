import { isSha256 } from '@/core/deduplication/duplicate-matcher'

type Fields = Record<string, unknown>

const STATUSES = ['unreviewed', 'under-review', 'ready', 'staged', 'excluded', 'needs-attention']
const SOURCES = ['local', 'google-drive']
const METHODS = ['user', 'accepted-recommendation', 'none']
const CONFIDENCE_LEVELS = ['high', 'medium', 'low', 'none']
const MD5_PATTERN = /^[0-9a-f]{32}$/

/**
 * Checks parsed manifest data without trusting its type, so it also works on a
 * file that is read back later. Returns one message per problem.
 */
export function validateManifest(value: unknown): readonly string[] {
  const errors: string[] = []
  const check = (condition: boolean, message: string) => {
    if (!condition) errors.push(message)
  }

  if (!isFields(value)) return ['The manifest is not an object']
  check(value.schema === 'cipherspan-staging-manifest', 'Unknown schema')
  check(value.schemaVersion === 2, 'Unsupported schema version')
  check(value.documentType === 'cleanup-plan', 'The document type must be a cleanup plan')
  check(value.authorizesDeletion === false, 'The manifest must not authorize deletion')
  check(isText(value.notice), 'The notice is missing')
  check(isDate(value.generatedAt), 'The generation date is invalid')

  const scan = isFields(value.scan) ? value.scan : {}
  check(isText(scan.scanId), 'The scan ID is missing')
  check(typeof scan.rootName === 'string', 'The folder name is missing')
  check(isDate(scan.detectedAt), 'The detection date is invalid')
  check(typeof scan.currentAtExport === 'boolean', 'The scan state is missing')

  const revalidation = isFields(value.revalidation) ? value.revalidation : {}
  check(revalidation.required === true, 'Revalidation must be required')
  check(isText(revalidation.instructions), 'The revalidation instructions are missing')

  if (!Array.isArray(value.groups)) return [...errors, 'The group list is missing']
  const groups: readonly unknown[] = value.groups
  const groupIds = new Set<unknown>()
  const fileIds = new Set<unknown>()
  const sums = { stagedGroups: 0, removalCandidates: 0, stagedBytes: 0 }

  groups.forEach((group, index) => {
    if (!isFields(group)) {
      errors.push(`Group ${index + 1} is not an object`)
      return
    }
    for (const error of validateGroup(group, scan.scanId)) {
      errors.push(`Group ${index + 1}: ${error}`)
    }
    check(!groupIds.has(group.groupId), `Group ${index + 1} is listed twice`)
    groupIds.add(group.groupId)
    for (const file of listFiles(group)) {
      check(!fileIds.has(file.fileId), `Group ${index + 1}: a file is listed more than once`)
      fileIds.add(file.fileId)
    }
    if (group.stagingStatus === 'staged' && Array.isArray(group.removalCandidates)) {
      const count = group.removalCandidates.length
      sums.stagedGroups += 1
      sums.removalCandidates += count
      sums.stagedBytes += count * Number(group.sizeBytes)
    }
  })

  const totals = isFields(value.totals) ? value.totals : {}
  for (const [name, sum] of Object.entries(sums)) {
    check(totals[name] === sum, `The total "${name}" does not match the groups`)
  }
  check(
    isCount(totals.groups) &&
      isCount(totals.unreviewedGroups) &&
      totals.groups - totals.unreviewedGroups === groups.length,
    'The number of groups does not match',
  )
  return errors
}

function validateGroup(group: Fields, scanId: unknown): readonly string[] {
  const errors: string[] = []
  const check = (condition: boolean, message: string) => {
    if (!condition) errors.push(message)
  }
  const isStaged = group.stagingStatus === 'staged'
  const approval = isFields(group.userApproval) ? group.userApproval : {}
  const selection = isFields(group.selection) ? group.selection : {}
  const files = listFiles(group)
  const candidates = Array.isArray(group.removalCandidates) ? group.removalCandidates : []

  check(isText(group.groupId), 'the ID is missing')
  check(group.scanId === scanId, 'it belongs to another scan')
  check(isDate(group.detectedAt), 'the detection date is invalid')
  check(typeof group.sha256 === 'string' && isSha256(group.sha256), 'the SHA-256 hash is invalid')
  check(isCount(group.sizeBytes), 'the file size is invalid')
  check(STATUSES.includes(String(group.stagingStatus)), 'the status is unknown')
  check(isText(selection.reason), 'the selection reason is missing')
  check(METHODS.includes(String(selection.method)), 'the selection method is unknown')
  check(
    (selection.method === 'none') === (group.retainedFile === null),
    'the selection method does not match the retained file',
  )
  check(
    isValidRecommendation(selection.recommendation, files),
    'the recommendation is invalid',
  )
  check(approval.approved === isStaged, 'the approval does not match the status')
  check(files.length >= 2, 'it has fewer than two files')
  for (const name of ['removalCandidates', 'excludedFiles', 'undecidedFiles']) {
    check(Array.isArray(group[name]), `the list "${name}" is missing`)
  }

  if (isStaged) {
    check(isDate(approval.approvedAt), 'the approval date is missing')
    check(isFields(group.retainedFile), 'it is staged without a retained file')
    check(candidates.length > 0, 'it is staged without removal candidates')
    check(files.every((file) => matchesGroup(file, group)), 'its files are not identical')
  } else {
    check(candidates.length === 0, 'it proposes removals without being staged')
  }
  for (const file of files) {
    check(isValidFile(file), `the details of "${String(file.relativePath)}" are incomplete`)
  }
  return errors
}

function listFiles(group: Fields): readonly Fields[] {
  return [group.retainedFile, group.removalCandidates, group.excludedFiles, group.undecidedFiles]
    .flat()
    .filter(isFields)
}

function isValidRecommendation(value: unknown, files: readonly Fields[]): boolean {
  if (value === null) return true
  if (!isFields(value)) return false
  const hasFile = files.some((file) => file.fileId === value.fileId)
  return (
    isCount(value.engineVersion) &&
    CONFIDENCE_LEVELS.includes(String(value.confidence)) &&
    (value.confidence === 'none' ? value.fileId === null : hasFile) &&
    Array.isArray(value.reasons) &&
    Array.isArray(value.cautions) &&
    Array.isArray(value.candidates)
  )
}

function matchesGroup(file: Fields, group: Fields): boolean {
  return file.sha256 === group.sha256 && file.sizeBytes === group.sizeBytes
}

function isValidFile(file: Fields): boolean {
  return (
    isText(file.fileId) &&
    isText(file.sourceId) &&
    SOURCES.includes(String(file.source)) &&
    isText(file.name) &&
    isText(file.relativePath) &&
    isCount(file.sizeBytes) &&
    (file.modifiedAt === null || isDate(file.modifiedAt)) &&
    typeof file.sha256 === 'string' &&
    isSha256(file.sha256) &&
    typeof file.md5 === 'string' &&
    MD5_PATTERN.test(file.md5)
  )
}

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}
