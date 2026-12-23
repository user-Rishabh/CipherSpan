import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import type { FileNode } from '@/types'

const STATUS_LABELS = { pending: 'Not calculated', cancelled: 'Cancelled', failed: 'Failed' }

/** Start of the SHA-256 hash, with both complete hashes in the tooltip. */
export function HashCell({ file: { hashes, hashStatus, hashFailure } }: { file: FileNode }) {
  if (hashStatus === 'hashed' && hashes) {
    return (
      <td
        className="truncate px-4 py-2.5 font-mono text-[0.8125rem] text-muted-foreground"
        title={`SHA-256: ${hashes.sha256}\nMD5: ${hashes.md5}`}
      >
        {hashes.sha256}
      </td>
    )
  }
  const label = hashFailure
    ? HASH_FAILURE_LABELS[hashFailure]
    : STATUS_LABELS[hashStatus === 'hashed' ? 'pending' : hashStatus]
  return (
    <td className="truncate px-4 py-2.5 text-muted-foreground" title={label}>
      {label}
    </td>
  )
}
