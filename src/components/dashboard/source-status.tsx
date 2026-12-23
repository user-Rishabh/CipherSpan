import { Fragment } from 'react'

import { BrandMark } from '@/components/layout/brand-mark'
import { SourceItem } from '@/components/scanner/source-item'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { FileSource } from '@/types'

/** The line joining two sources is dashed until both are connected. */
function SourceLink({ connected }: { connected: boolean }) {
  const line = cn(
    'flex-1 border-input max-md:border-t md:border-l',
    connected ? 'border-solid border-primary' : 'border-dashed',
  )
  return (
    <div className="flex items-center max-md:px-5 md:flex-col" aria-hidden>
      <span className={line} />
      <BrandMark className={cn('m-2.5 size-6', !connected && 'opacity-45 grayscale')} />
      <span className={line} />
    </div>
  )
}

export function SourceStatus({ sources }: { sources: readonly FileSource[] }) {
  const allConnected = sources.every((source) => source.connection.status === 'connected')

  return (
    <section aria-labelledby="sources-heading">
      <h2 id="sources-heading" className="font-semibold">
        Storage sources
      </h2>
      <Card className="mt-3 flex flex-col md:flex-row">
        {sources.map((source, index) => (
          <Fragment key={source.id}>
            {index > 0 && <SourceLink connected={allConnected} />}
            <SourceItem source={source} className="flex-1 p-5" />
          </Fragment>
        ))}
      </Card>
    </section>
  )
}
