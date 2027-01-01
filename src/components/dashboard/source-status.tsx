import { ArrowLeftRight } from 'lucide-react'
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
    <section aria-labelledby="places-heading" className="space-y-3.5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="places-heading" className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
          Places you can scan
        </h2>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {sources.map((source) => (
          <li key={source.id}>
            <Card className="flex h-full flex-col overflow-hidden transition-shadow duration-150 hover:shadow-lifted">
              <div className="p-5">
                <SourceItem source={source} />
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border/80 bg-surface-warm/70 px-5 py-3.5 text-sm">
                <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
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
            </Card>
          </li>
        ))}
      </ul>
      {areBothScanned && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-primary/25 bg-accent/45 px-5 py-4 text-sm">
          <div className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-primary-strong shadow-sheet">
              <ArrowLeftRight className="size-4" aria-hidden />
            </span>
            <p className="text-foreground">
              Both storage places are scanned. Find files that exist on this computer and in Google
              Drive.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to={ROUTES.crossDuplicates}>Compare Local & Drive</Link>
          </Button>
        </Card>
      )}
    </section>
  )
}
