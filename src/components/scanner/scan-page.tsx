import { Info } from 'lucide-react'

import { PageHeader } from '@/components/layout/page-header'
import { ScanSteps } from '@/components/scanner/scan-steps'
import { SourceItem } from '@/components/scanner/source-item'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFileSources } from '@/hooks/use-file-sources'

export function ScanPage() {
  const sources = useFileSources()

  return (
    <>
      <PageHeader
        title="Scan Files"
        description="Choose where to look for duplicates. Scanning only reads your files; it never moves or deletes them."
      />

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[1fr_17rem]">
        <section aria-labelledby="scan-sources-heading">
          <h2 id="scan-sources-heading" className="font-semibold">
            Sources
          </h2>
          <Card className="mt-3">
            <ul className="divide-y">
              {sources.map((source) => (
                <li key={source.id}>
                  <SourceItem source={source} className="p-5" />
                </li>
              ))}
            </ul>
            <div className="flex flex-col gap-4 rounded-b-lg border-t bg-muted/60 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p id="scan-unavailable" className="flex gap-2.5 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Connecting sources and scanning aren't available in this version yet.
              </p>
              <Button disabled aria-describedby="scan-unavailable">
                Start scan
              </Button>
            </div>
          </Card>
        </section>
        <ScanSteps />
      </div>
    </>
  )
}
