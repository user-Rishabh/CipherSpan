import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import type { FileNode } from '@/types'

const STATUS_LABELS = {
  pending: 'Not checked yet',
  cancelled: 'Not checked',
  failed: 'Failed',
  'unique-size': 'Not read: the only file of this size',
}

function getChecksums({ hashes, origin }: FileNode) {
  return origin.kind === 'google-drive' ? origin.checksums : hashes
}

export function hasTechnicalInfo(file: FileNode): boolean {
  return file.origin.kind === 'google-drive' || file.hashStatus !== 'pending'
}

/** Checksums and identifiers of one file, for advanced users. The tooltip has them in full. */
export function HashCell({ file }: { file: FileNode }) {
  const { hashStatus, hashFailure, origin } = file
  const checksums = getChecksums(file)
  const lines = [
    checksums?.sha256 && `SHA-256: ${checksums.sha256}`,
    checksums?.md5 && `MD5: ${checksums.md5}`,
    origin.kind === 'google-drive' && `File ID: ${origin.driveFileId}`,
  ].filter((line) => typeof line === 'string')
  if (lines.length === 0) {
    lines.push(
      hashFailure
        ? HASH_FAILURE_LABELS[hashFailure]
        : STATUS_LABELS[hashStatus === 'hashed' ? 'pending' : hashStatus],
    )
  }
  return (
    <td className="px-4 py-2.5 text-[0.8125rem] text-muted-foreground" title={lines.join('\n')}>
      {lines.map((line) => (
        <span key={line} className="block truncate">
          {line}
        </span>
      ))}
    </td>
  )
}
