import { Cloud, HardDrive, History, Trash2, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { CleanupReport, DriveCleanupReport, ScanSummary } from '@/types'

const MAX_VISIBLE = 6

const SCAN_LABELS: Record<ScanSummary['status'], string> = {
  completed: 'Scan completed',
  cancelled: 'Scan stopped by you',
  failed: 'Scan stopped early',
}

interface Activity {
  id: string
  icon: LucideIcon
  title: string
  detail: string
  time: string
}

interface RecentActivityProps {
  scans: readonly ScanSummary[]
  localReports: readonly CleanupReport[]
  driveReports: readonly DriveCleanupReport[]
}

function count(value: number): string {
  return `${formatCount(value)} ${value === 1 ? 'file' : 'files'}`
}

function listActivity({ scans, localReports, driveReports }: RecentActivityProps) {
  const activity: Activity[] = [
    ...scans.map((scan) => ({
      id: scan.id,
      icon: HardDrive,
      title: `${SCAN_LABELS[scan.status]}: ${scan.rootName}`,
      detail: `${count(scan.filesScanned)}, ${formatBytes(scan.bytesScanned)}`,
      time: scan.finishedAt,
    })),
    ...localReports.map(({ sessionId, rootName, totals, startedAt }) => ({
      id: sessionId,
      icon: Trash2,
      title: `Duplicates removed: ${rootName}`,
      detail: `${count(totals.deletedFiles)} deleted, ${formatBytes(totals.recoveredBytes)}`,
      time: startedAt,
    })),
    ...driveReports.map(({ sessionId, account, totals, startedAt }) => ({
      id: sessionId,
      icon: Cloud,
      title: `Duplicates removed: ${account}`,
      detail: `${count(totals.trashedFiles)} moved to Trash, ${formatBytes(totals.trashedBytes)}`,
      time: startedAt,
    })),
  ]
  return activity.sort((a, b) => (a.time < b.time ? 1 : -1)).slice(0, MAX_VISIBLE)
}

export function RecentActivity(props: RecentActivityProps) {
  const activity = listActivity(props)
  const hasCleanups = props.localReports.length + props.driveReports.length > 0

  return (
    <Card className="flex flex-col">
      <div className="flex items-baseline justify-between gap-4 px-5 pt-5">
        <h2 className="font-semibold">Recent activity</h2>
        {hasCleanups && (
          <Link
            to={ROUTES.cleanupHistory}
            className="rounded-sm text-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            See All Activity
          </Link>
        )}
      </div>
      {activity.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity yet"
          description="Your scans and removed duplicates will be listed here."
        />
      ) : (
        <ul className="mt-2 divide-y">
          {activity.map(({ id, icon: Icon, title, detail, time }) => (
            <li key={id} className="flex gap-3.5 px-5 py-3.5 text-sm">
              <Icon className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{title}</p>
                <p className="mt-0.5 text-muted-foreground tabular-nums">{detail}</p>
              </div>
              <time dateTime={time} className="shrink-0 text-muted-foreground">
                {formatDateTime(time)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
