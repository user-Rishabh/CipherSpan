import type { ReactNode } from 'react'

import { Card } from '@/components/ui/card'
import { formatBytes, formatCount } from '@/lib/format'
import { sumKnown, type SourceFacts } from '@/lib/overview'
import type { CleanupReport, DriveCleanupReport } from '@/types'

interface Metric {
  label: string
  value: string | null
  /** Said instead of the value when there is none. */
  missing: string
  detail: ReactNode
}

function count(value: number | null): string | null {
  return value === null ? null : formatCount(value)
}

/** "12 local, 30 in Google Drive", leaving out what is not known. */
function split(sources: readonly SourceFacts[], getValue: (facts: SourceFacts) => number | null) {
  const parts = sources.flatMap((facts) => {
    const value = count(getValue(facts))
    return value === null ? [] : [`${value} ${facts.kind === 'local' ? 'local' : 'in Google Drive'}`]
  })
  return parts.join(', ')
}

interface SummaryCardsProps {
  sources: readonly SourceFacts[]
  localReports: readonly CleanupReport[]
  driveReports: readonly DriveCleanupReport[]
}

export function SummaryCards({ sources, localReports, driveReports }: SummaryCardsProps) {
  const deletedBytes = localReports.reduce((sum, { totals }) => sum + totals.recoveredBytes, 0)
  const trashedBytes = driveReports.reduce((sum, { totals }) => sum + totals.trashedBytes, 0)
  const hasCleanups = localReports.length + driveReports.length > 0
  const groups = sumKnown(sources.map(({ duplicateGroups }) => duplicateGroups))
  const reviewed = sumKnown(sources.map(({ reviewedGroups }) => reviewedGroups))

  const metrics: readonly Metric[] = [
    {
      label: 'Files listed',
      value: count(sumKnown(sources.map(({ filesListed }) => filesListed))),
      missing: 'No scan on this visit',
      detail: split(sources, ({ filesListed }) => filesListed),
    },
    {
      label: 'Duplicate groups',
      value: count(groups),
      missing: 'Nothing compared yet',
      detail: split(sources, ({ duplicateGroups }) => duplicateGroups),
    },
    {
      label: 'Groups reviewed',
      value: count(reviewed),
      missing: 'No plan yet',
      detail:
        groups !== null && reviewed !== null && groups > 0
          ? `of ${formatCount(groups)}`
          : 'No groups to review',
    },
    {
      label: 'Cleaned up',
      value: hasCleanups ? formatBytes(deletedBytes + trashedBytes) : null,
      missing: 'No cleanup yet',
      detail: [
        localReports.length > 0 && `${formatBytes(deletedBytes)} deleted here`,
        driveReports.length > 0 && `${formatBytes(trashedBytes)} moved to Drive trash`,
      ]
        .filter(Boolean)
        .join(', '),
    },
  ]

  return (
    <Card>
      <dl className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        {metrics.map(({ label, value, missing, detail }) => (
          <div key={label} className="flex flex-col p-5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-[1.75rem] leading-8 font-semibold tracking-[-0.02em]">
              {value ?? (
                <span className="text-subtle" aria-hidden>
                  –
                </span>
              )}
            </dd>
            <dd className="mt-1.5 text-sm text-muted-foreground">
              {value === null ? missing : detail}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
