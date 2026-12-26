import { useMemo } from 'react'

import { describeUnverified } from '@/components/cross-environment/cross-labels'
import { DriveLink } from '@/components/drive/drive-link'
import { ScannedFilesTable } from '@/components/scanner/scanned-files-table'
import type { CrossUnverifiedFile } from '@/core/cross-environment/cross-matcher'
import type { FileNode } from '@/types'

interface CrossUnverifiedFilesProps {
  unverified: readonly CrossUnverifiedFile[]
  rootName: string
}

/** Files with a file of the same size on the other side, but nothing to confirm a match with. */
export function CrossUnverifiedFiles({ unverified, rootName }: CrossUnverifiedFilesProps) {
  const files = useMemo(() => unverified.map(({ file }) => file), [unverified])
  const column = useMemo(() => {
    const byId = new Map(unverified.map((item) => [item.file.id, item]))
    return {
      label: 'Why',
      render: (file: FileNode) => {
        const item = byId.get(file.id)
        if (!item) return <td />
        const { place, reason, hint } = describeUnverified(item)
        const link = file.origin.kind === 'google-drive' ? file.origin.webViewLink : null
        return (
          <td className="px-4 py-2.5">
            <span className="flex items-center justify-between gap-2">
              <span>
                <span className="block">{place}</span>
                <span className="block text-muted-foreground">{reason}</span>
                <span className="block text-muted-foreground">{hint}</span>
              </span>
              {link && <DriveLink name={file.name} href={link} />}
            </span>
          </td>
        )
      },
    }
  }, [unverified])

  return (
    <ScannedFilesTable
      files={files}
      rootName={rootName}
      title="Match not confirmed"
      extraColumn={column}
    />
  )
}
