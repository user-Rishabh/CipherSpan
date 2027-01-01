import type { CleanupItem } from '@/core/cleanup/cleanup-plan'
import type { CleanupAccess } from '@/core/cleanup/cleanup-types'
import { classifyFileError } from '@/core/file-errors'
import type { CleanupReason, ContentHashes, FileNode } from '@/types'

export type HashFile = (file: File) => Promise<ContentHashes>

export interface CleanupDiagnostic {
  stage:
    | 'pre-move-retained'
    | 'pre-move-candidate'
    | 'post-move-retained'
    | 'post-move-candidate'
  condition: 'missing-or-unreadable' | 'size-mismatch' | 'last-modified-drift' | 'hash-mismatch'
  recoveredByHash: boolean
}

export interface CleanupStep {
  access: CleanupAccess
  hashFile: HashFile
  /** Whether the user's approval still covers this file. Read again before deletion. */
  isApproved: () => boolean
  isCancelled: () => boolean
  onVerified: () => void
  /** Records the intention. Deletion does not begin unless this succeeds. */
  beforeDelete: (temporaryName: string) => Promise<void>
  /** Optional privacy-safe diagnostic callback (no filenames or file contents). */
  onDiagnostic?: (diagnostic: CleanupDiagnostic) => void
}

export type CleanupResult =
  | { outcome: 'deleted' }
  | { outcome: 'skipped' | 'failed'; reason: CleanupReason; temporaryName?: string }
  | { outcome: 'cancelled' }

/** Ends the processing of one file. */
class CleanupStop extends Error {
  readonly result: CleanupResult

  constructor(result: CleanupResult) {
    super(result.outcome)
    this.result = result
  }
}

const skip = (reason: CleanupReason) => new CleanupStop({ outcome: 'skipped', reason })
const fail = (reason: CleanupReason, temporaryName?: string) =>
  new CleanupStop({ outcome: 'failed', reason, temporaryName })

/**
 * Verifies one approved file and deletes it. Any doubt ends in `skipped`, with
 * the file left as it was. Errors from `beforeDelete` are passed on, because
 * nothing may be deleted without an audit record.
 */
export async function cleanUpFile(item: CleanupItem, step: CleanupStep): Promise<CleanupResult> {
  try {
    const verified = await verify(item, step)
    step.onVerified()
    await deleteVerified(item, step, verified)
    return { outcome: 'deleted' }
  } catch (error) {
    if (error instanceof CleanupStop) return error.result
    throw error
  }
}

interface Verified {
  retained: File
  candidate: File
}

async function verify({ group, file }: CleanupItem, step: CleanupStep): Promise<Verified> {
  const { access } = step
  const { retained } = group
  if (file.id === retained.id || file.relativePath === retained.relativePath) {
    throw skip('is-retained-file')
  }
  if (!step.isApproved()) throw skip('not-approved')

  for (const node of [file, retained]) {
    const isInPlace = await access.isInScannedPlace(node).catch(() => false)
    if (!isInPlace) throw skip('outside-folder')
  }
  // Errors count as "same", because the answer decides whether data can be lost.
  if (await access.isSameEntry(file, retained).catch(() => true)) throw skip('same-file')

  // The retained copy comes first: without it, the other file is no duplicate.
  const retainedFile = await openRetained(retained, access)
  if (retainedFile.size !== group.sizeBytes) throw skip('retained-changed')
  if ((await hash(retainedFile, step, 'retained-unreadable')) !== group.sha256) {
    throw skip('retained-changed')
  }
  stopIfCancelled(step)

  const candidate = await openCandidate(file, access)
  if (candidate.size !== group.sizeBytes) throw skip('size-changed')
  if ((await hash(candidate, step, 'unreadable')) !== group.sha256) throw skip('content-changed')
  stopIfCancelled(step)

  // Hashing can take minutes, so make sure nothing moved on in the meantime.
  if (
    !(await isSameVerifiedFile(
      await openRetained(retained, access),
      retainedFile,
      group.sha256,
      step,
      'pre-move-retained',
    ))
  ) {
    throw skip('changed-during-check')
  }
  if (
    !(await isSameVerifiedFile(
      await openCandidate(file, access),
      candidate,
      group.sha256,
      step,
      'pre-move-candidate',
    ))
  ) {
    throw skip('changed-during-check')
  }
  if (!step.isApproved()) throw skip('not-approved')
  return { retained: retainedFile, candidate }
}

/**
 * Deletes in two stages. A junction or link can make one file on disk appear at
 * two paths, with matching hashes and handles that the browser calls different.
 * The file is therefore renamed first. If the retained copy disappears with it,
 * they were the same file, and the rename is undone.
 */
async function deleteVerified(
  { group, file }: CleanupItem,
  step: CleanupStep,
  verified: Verified,
): Promise<void> {
  const { access } = step
  const temporaryName = `cipherspan-${crypto.randomUUID().slice(0, 8)}-${file.name}`
  await step.beforeDelete(temporaryName)

  try {
    await access.setAside(file, temporaryName)
  } catch {
    throw fail('set-aside-failed')
  }

  /** Puts the file back, then reports why it was not deleted. */
  const giveUp = async (stop: CleanupStop) => {
    try {
      await access.restore(file)
    } catch {
      return fail('restore-failed', temporaryName)
    }
    return stop
  }

  const isRetainedSeparate = await access.open(group.retained).then(
    (current) =>
      isSameVerifiedFile(
        current,
        verified.retained,
        group.sha256,
        step,
        'post-move-retained',
      ),
    () => {
      step.onDiagnostic?.({
        stage: 'post-move-retained',
        condition: 'missing-or-unreadable',
        recoveredByHash: false,
      })
      return false
    },
  )
  if (!isRetainedSeparate) throw await giveUp(skip('same-file'))

  const isSameCandidate = await access.open(file).then(
    (current) =>
      isSameVerifiedFile(
        current,
        verified.candidate,
        group.sha256,
        step,
        'post-move-candidate',
      ),
    () => {
      step.onDiagnostic?.({
        stage: 'post-move-candidate',
        condition: 'missing-or-unreadable',
        recoveredByHash: false,
      })
      return false
    },
  )
  if (!isSameCandidate) throw await giveUp(skip('changed-during-check'))

  try {
    await access.remove(file)
  } catch {
    throw await giveUp(fail('delete-failed'))
  }
  // Report a deletion only once the file is really gone.
  const isGone = await access.open(file).then(
    () => false,
    (error: unknown) => classifyFileError(error) === 'not-found',
  )
  if (!isGone) throw await giveUp(fail('delete-failed'))
}

async function openCandidate(file: FileNode, access: CleanupAccess): Promise<File> {
  try {
    return await access.open(file)
  } catch (error) {
    throw skip(classifyFileError(error))
  }
}

async function openRetained(file: FileNode, access: CleanupAccess): Promise<File> {
  try {
    return await access.open(file)
  } catch (error) {
    throw skip(
      classifyFileError(error) === 'not-found' ? 'retained-missing' : 'retained-unreadable',
    )
  }
}

async function hash(file: File, step: CleanupStep, unreadable: CleanupReason): Promise<string> {
  try {
    return (await step.hashFile(file)).sha256
  } catch (error) {
    const reason = (error as { reason?: unknown }).reason
    const isEngineProblem = reason === 'worker-failed' || reason === 'hash-error'
    throw skip(isEngineProblem ? 'hash-failed' : unreadable)
  }
}

async function isSameVerifiedFile(
  current: File,
  before: File,
  expectedSha256: string,
  step: CleanupStep,
  stage: CleanupDiagnostic['stage'],
): Promise<boolean> {
  if (current.size !== before.size) {
    step.onDiagnostic?.({ stage, condition: 'size-mismatch', recoveredByHash: false })
    return false
  }
  if (current.lastModified === before.lastModified) return true

  // OS file operations (such as FileSystemFileHandle.move on Windows) can update lastModified
  // without altering contents; re-verify full SHA-256 before accepting or rejecting.
  try {
    const actualSha256 = (await step.hashFile(current)).sha256
    const matches = actualSha256 === expectedSha256
    step.onDiagnostic?.({
      stage,
      condition: matches ? 'last-modified-drift' : 'hash-mismatch',
      recoveredByHash: matches,
    })
    return matches
  } catch {
    step.onDiagnostic?.({ stage, condition: 'missing-or-unreadable', recoveredByHash: false })
    return false
  }
}

function stopIfCancelled(step: CleanupStep): void {
  if (step.isCancelled()) throw new CleanupStop({ outcome: 'cancelled' })
}
