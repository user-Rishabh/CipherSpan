import { Link } from 'react-router'

import { SourceItem } from '@/components/scanner/source-item'
import { Button } from '@/components/ui/button'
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

function describeScan(facts: SourceFacts | undefined, isScanning: boolean): string {
  if (isScanning) return 'Scanning now'
  if (!facts || facts.filesListed === null) return 'Not scanned since you opened CipherSpan'
  return `${facts.wasStopped ? 'Scan stopped early after' : 'Scanned:'} ${formatCount(facts.filesListed)} ${facts.filesListed === 1 ? 'file' : 'files'}, ${formatBytes(facts.bytesListed ?? 0)}`
}

/** Where the user can scan, and what has been scanned already. */
export function SourceStatus({ sources, facts, scanning }: SourceStatusProps) {
  const areBothScanned = facts.every(({ filesListed }) => (filesListed ?? 0) > 0)
  return (
    <section aria-labelledby="places-heading">
      <h2 id="places-heading" className="font-semibold">
        Places you can scan
      </h2>
      <Card className="mt-3">
        <ul className="grid divide-y md:grid-cols-2 md:divide-x md:divide-y-0">
          {sources.map((source) => (
            <li key={source.id} className="flex flex-col gap-4 p-5">
              <SourceItem source={source} />
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pl-9 text-sm">
                <span className="text-muted-foreground tabular-nums">
                  {describeScan(
                    facts.find(({ kind }) => kind === source.kind),
                    scanning[source.kind],
                  )}
                </span>
                <Button asChild variant="outline">
                  <Link to={source.kind === 'local' ? ROUTES.scan : ROUTES.drive}>
                    {source.kind === 'local' ? 'Open My Computer' : 'Open Google Drive'}
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {areBothScanned && (
          <p className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 text-sm">
            <span className="text-muted-foreground">
              You can also find files that are both on this computer and in Google Drive.
            </span>
            <Link
              to={ROUTES.crossDuplicates}
              className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              Compare Local & Drive
            </Link>
          </p>
        )}
      </Card>
    </section>
  )
}
