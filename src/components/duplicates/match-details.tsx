import type { ReactNode } from 'react'

import { Fingerprint } from '@/components/duplicates/fingerprint'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { formatBytes, formatCount } from '@/lib/format'
import type { ChecksumAlgorithm } from '@/types'

const NAMES: Record<ChecksumAlgorithm, string> = { md5: 'MD5', sha256: 'SHA-256' }
const MAX_IDS = 10
const exactBytes = new Intl.NumberFormat()

interface MatchDetailsProps {
  fingerprint: { algorithm: ChecksumAlgorithm; value: string }
  /** All algorithms that took part in the match, if more than one did. */
  algorithms?: readonly ChecksumAlgorithm[]
  isVerified: boolean
  sizeBytes: number
  groupId: string
  /** Files with an identifier of their own, as in Google Drive. */
  driveFiles?: readonly { name: string; id: string }[]
  children?: ReactNode
}

/** How a match was verified. For advanced users, so it starts closed. */
export function MatchDetails({
  fingerprint: { algorithm, value },
  algorithms = [algorithm],
  isVerified,
  sizeBytes,
  groupId,
  driveFiles = [],
  children,
}: MatchDetailsProps) {
  return (
    <TechnicalDetails className="mt-4">
      <DetailList
        items={[
          [
            'Verification status',
            isVerified ? 'Verified: size and checksum match' : 'Not confirmed: checksums disagree',
          ],
          ['Compared by', algorithms.map((name) => NAMES[name]).join(' and ')],
          [
            'Size of each file',
            `${exactBytes.format(sizeBytes)} bytes (${formatBytes(sizeBytes)}), the same for all`,
          ],
          ['Group ID', groupId],
        ]}
      />
      <div className="mt-4 border-t pt-4">
        <Fingerprint algorithm={algorithm} value={value} isVerified={isVerified} />
      </div>
      {algorithms.includes('md5') && (
        <p className="mt-4 max-w-prose leading-relaxed text-muted-foreground">
          Google gave no SHA-256 for at least one of these files, so MD5 was used. Accidental
          matches are practically impossible, but someone can make a file on purpose that has the
          MD5 of another.
        </p>
      )}
      {driveFiles.length > 0 && (
        <div className="mt-4 border-t pt-4">
          <p className="mb-2 font-medium">Google Drive file IDs</p>
          <ul className="space-y-1">
            {driveFiles.slice(0, MAX_IDS).map(({ name, id }) => (
              <li key={id} className="break-all">
                {name}: <span className="text-muted-foreground">{id}</span>
              </li>
            ))}
            {driveFiles.length > MAX_IDS && (
              <li>and {formatCount(driveFiles.length - MAX_IDS)} more</li>
            )}
          </ul>
        </div>
      )}
      {children}
    </TechnicalDetails>
  )
}
