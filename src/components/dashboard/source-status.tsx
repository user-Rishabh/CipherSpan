import { Link } from 'react-router'

import { SourceItem } from '@/components/scanner/source-item'
import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import type { SourceFacts } from '@/lib/overview'
import { ROUTES } from '@/lib/routes'
import type { FileSource } from '@/types'

interface SourceStatusProps {
  sources: readonly FileSource[]
  facts: readonly SourceFacts[]
  scanning: Readonly<Record<FileSource['kind'], boolean>>
}

function describeListing(facts: SourceFacts | undefined, isScanning: boolean): string {
  if (isScanning) return 'Scan in progress'
  if (!facts || facts.filesListed === null) return 'Not scanned on this visit'
  return `${formatCount(facts.filesListed)} ${facts.filesListed === 1 ? 'file' : 'files'}, ${formatBytes(facts.bytesListed ?? 0)}`
}

export function SourceStatus({ sources, facts, scanning }: SourceStatusProps) {
  return (
    <Card className="flex flex-col">
      <h2 className="px-5 pt-5 font-semibold">Storage</h2>
      <ul className="flex flex-1 flex-col divide-y">
        {sources.map((source) => (
          <li key={source.id} className="flex flex-1 flex-col justify-center gap-3 p-5">
            <SourceItem source={source} />
            <div className="flex flex-wrap items-center justify-between gap-2 pl-9 text-sm">
              <span className="tabular-nums">
                {describeListing(
                  facts.find(({ kind }) => kind === source.kind),
                  scanning[source.kind],
                )}
              </span>
              <Link
                to={source.kind === 'local' ? ROUTES.scan : ROUTES.drive}
                className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {source.kind === 'local' ? 'Open Local Files' : 'Open Google Drive'}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
