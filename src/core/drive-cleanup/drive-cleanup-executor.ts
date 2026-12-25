import { getMasterId, type DriveCleanupItem } from '@/core/drive-cleanup/drive-cleanup-plan'
import type {
  DriveCleanupFile,
  DriveFileSnapshot,
  DriveTrashAccess,
} from '@/core/drive-cleanup/drive-cleanup-types'
import type { LocalMasterVerifier } from '@/core/drive-cleanup/local-master-verifier'
import { DriveError, type DriveErrorKind } from '@/core/drive/drive-types'
import type { ChecksumAlgorithm, ContentFingerprint, DriveCleanupReason } from '@/types'

/** Requests to move one file. Every one is preceded by a complete new check. */
export const MAX_TRASH_ATTEMPTS = 3
const RETRY_DELAY_MS = 2_000

const ALGORITHMS: readonly ChecksumAlgorithm[] = ['sha256', 'md5']

const ERROR_REASONS: Record<DriveErrorKind, DriveCleanupReason> = {
  'sign-in-expired': 'sign-in-expired',
  'access-denied': 'permission-denied',
  'api-disabled': 'api-disabled',
  'not-found': 'not-found',
  'rate-limited': 'rate-limited',
  network: 'network',
  server: 'server',
  unexpected: 'unexpected',
}

export type DriveCleanupResult =
  | { outcome: 'trashed'; attempts: number }
  | { outcome: 'skipped' | 'failed' | 'unknown'; reason: DriveCleanupReason; attempts: number }
  /** Stopped at a point where the file is known to be in place. */
  | { outcome: 'cancelled'; attempts: number }

export interface DriveCleanupContext {
  access: DriveTrashAccess
  /** Checks copies to keep that are on this computer. */
  localMasters: LocalMasterVerifier
  /** Whether the current plan still supports the user's approval of this file. */
  isApproved: () => boolean
  /** Aborts checks and waiting, but never a request that changes a file. */
  signal: AbortSignal
  /** Must finish saving the audit record before the file may be touched. */
  beforeTrash: (attempts: number) => Promise<void>
}

/** Verifies one approved file against its latest state and moves it to the trash. */
export async function trashDriveFile(
  item: DriveCleanupItem,
  { access, localMasters, isApproved, signal, beforeTrash }: DriveCleanupContext,
): Promise<DriveCleanupResult> {
  const { group, file } = item
  const { driveFileId } = file
  let attempts = 0

  for (;;) {
    if (!isApproved()) return { outcome: 'skipped', reason: 'not-approved', attempts }
    if (driveFileId === getMasterId(group.master)) {
      return { outcome: 'skipped', reason: 'is-master', attempts }
    }

    try {
      // The master comes first, so that the check of the candidate is the most recent one.
      const problem =
        (await checkMaster(item, access, localMasters, signal)) ??
        (await checkCandidate(item, access, signal)) ??
        (await confirmLocalMaster(item, localMasters))
      // An earlier request took effect late.
      if (problem === 'already-trashed' && attempts > 0) return { outcome: 'trashed', attempts }
      if (problem) return { outcome: 'skipped', reason: problem, attempts }
    } catch (error) {
      if (signal.aborted) return { outcome: 'cancelled', attempts }
      return { outcome: 'failed', reason: ERROR_REASONS[getKind(error)], attempts }
    }
    if (signal.aborted) return { outcome: 'cancelled', attempts }
    // The decision may have changed while Google was answering.
    if (!isApproved()) return { outcome: 'skipped', reason: 'not-approved', attempts }

    attempts += 1
    await beforeTrash(attempts)
    try {
      await access.moveToTrash(driveFileId)
      return { outcome: 'trashed', attempts }
    } catch (error) {
      const kind = getKind(error)
      const reason = ERROR_REASONS[kind]
      // Google refused these, so nothing has changed.
      const isRefused =
        kind === 'sign-in-expired' ||
        kind === 'access-denied' ||
        kind === 'api-disabled' ||
        kind === 'not-found'
      if (isRefused) return { outcome: 'failed', reason, attempts }

      // The request may have worked although its answer was lost. Look before doing more.
      let latest: DriveFileSnapshot
      try {
        latest = await access.read(driveFileId)
      } catch {
        // A rate limit is a refusal too. After anything else the result is open.
        return { outcome: kind === 'rate-limited' ? 'failed' : 'unknown', reason, attempts }
      }
      if (latest.isTrashed) return { outcome: 'trashed', attempts }
      if (attempts >= MAX_TRASH_ATTEMPTS) return { outcome: 'failed', reason, attempts }
      if (!(await wait(RETRY_DELAY_MS * attempts, signal)))
        return { outcome: 'cancelled', attempts }
    }
  }
}

async function checkMaster(
  { group }: DriveCleanupItem,
  access: DriveTrashAccess,
  localMasters: LocalMasterVerifier,
  signal: AbortSignal,
): Promise<DriveCleanupReason | null> {
  const { master, sizeBytes, fingerprint } = group
  if (master.kind === 'local') {
    return localMasters.verify({ file: master.file, sizeBytes, fingerprint }, signal)
  }
  const latest = await readIfPresent(access, master.driveFileId, signal)
  if (!latest) return 'master-not-found'
  if (latest.isTrashed) return 'master-trashed'
  if (!latest.isBinary || latest.sizeBytes !== sizeBytes) return 'master-changed'
  switch (compareContent(latest, master, fingerprint)) {
    case 'different':
      return 'master-changed'
    case 'unknown':
      return 'master-unverifiable'
    case 'same':
      return null
  }
}

/** The file on this computer may have changed while Google was answering. */
async function confirmLocalMaster(
  { group: { master, sizeBytes, fingerprint } }: DriveCleanupItem,
  localMasters: LocalMasterVerifier,
): Promise<DriveCleanupReason | null> {
  if (master.kind !== 'local') return null
  return localMasters.confirm({ file: master.file, sizeBytes, fingerprint })
}

async function checkCandidate(
  { group, file }: DriveCleanupItem,
  access: DriveTrashAccess,
  signal: AbortSignal,
): Promise<DriveCleanupReason | null> {
  const latest = await readIfPresent(access, file.driveFileId, signal)
  if (!latest) return 'not-found'
  if (latest.isTrashed) return 'already-trashed'
  if (!latest.isBinary) return 'type-changed'
  if (latest.sizeBytes !== group.sizeBytes) return 'size-changed'
  const content = compareContent(latest, file, group.fingerprint)
  if (content !== 'same') return content === 'different' ? 'checksum-changed' : 'checksum-missing'
  if (latest.isInSharedDrive) return 'shared-drive'
  if (!latest.isOwned) return 'not-owner'
  return latest.canTrash ? null : 'cannot-trash'
}

/**
 * The fingerprint of the group must be there and match. Any other checksum that was
 * recorded for the file must not contradict it. Only equal algorithms are compared.
 */
function compareContent(
  { checksums }: DriveFileSnapshot,
  recorded: DriveCleanupFile,
  { algorithm, value }: ContentFingerprint,
): 'same' | 'different' | 'unknown' {
  const isContradicted = ALGORITHMS.some((name) => {
    const before = recorded.checksums[name]
    const now = checksums[name]
    return before !== null && now !== null && before !== now
  })
  if (isContradicted) return 'different'
  const current = checksums[algorithm]
  if (current === null) return 'unknown'
  return current === value ? 'same' : 'different'
}

async function readIfPresent(
  access: DriveTrashAccess,
  fileId: string,
  signal: AbortSignal,
): Promise<DriveFileSnapshot | null> {
  try {
    return await access.read(fileId, { signal })
  } catch (error) {
    if (error instanceof DriveError && error.kind === 'not-found') return null
    throw error
  }
}

function getKind(error: unknown): DriveErrorKind {
  return error instanceof DriveError ? error.kind : 'unexpected'
}

/** Resolves to false when it was aborted. */
function wait(delayMs: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false)
    const abort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve(true)
    }, delayMs)
    signal.addEventListener('abort', abort, { once: true })
  })
}
