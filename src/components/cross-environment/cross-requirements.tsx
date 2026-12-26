import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router'

import { DRIVE_ERROR_MESSAGES } from '@/components/drive/drive-labels'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { CrossMatches, SideStatus } from '@/hooks/use-cross-matches'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

const count = (value: number, noun: string) =>
  `${formatCount(value)} ${noun}${value === 1 ? '' : 's'}`

function Side({
  title,
  status,
  description,
  failure,
  to,
}: {
  title: string
  status: SideStatus
  description: string
  /** Why the latest scan failed. */
  failure: string | null
  to: string
}) {
  const isReady = status === 'ready'
  return (
    <li className="flex items-center gap-4 p-5">
      {status === 'busy' && (
        <LoaderCircle className="size-5 shrink-0 animate-spin text-primary" aria-hidden />
      )}
      {isReady && <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />}
      {(status === 'missing' || status === 'needs-hashes') && (
        <CircleDashed className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        {failure !== null && status !== 'busy' && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {failure}
          </p>
        )}
      </div>
      {!isReady && (
        <Button asChild variant="outline">
          <Link to={to}>Open {title}</Link>
        </Button>
      )}
    </li>
  )
}

/** Shown until there is a result: what each side still needs, and the button to compare. */
export function CrossRequirements({ matches }: { matches: CrossMatches }) {
  const { state, match, local, drive, isLocked } = matches
  const hasFailed = state.status === 'failed'
  const unread = local.fileCount - local.readyCount

  const localText: Record<SideStatus, string> = {
    missing: 'Scan a folder on this computer first.',
    busy: 'CipherSpan is still working on your folder.',
    'needs-hashes': `${count(local.fileCount, 'file')} found. Next, select “Find Duplicate Files” on that page, so their contents are checked.`,
    ready:
      unread > 0
        ? `${count(local.readyCount, 'file')} ready. ${count(unread, 'file')} couldn't be checked, so they can't be matched.`
        : `${count(local.readyCount, 'file')} ready.`,
  }
  const driveText: Record<SideStatus, string> = {
    missing: 'Connect Google Drive and scan it first.',
    busy: 'Google Drive is being scanned.',
    'needs-hashes': '',
    ready: `${count(drive.fileCount, 'file')} ready.`,
  }

  return (
    <Card>
      <div className="p-5">
        <h2 className="font-semibold">Compare this computer with Google Drive</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          CipherSpan looks for files that you have in both places. If needed, it first reads files
          of your folder that have the same size as a file in Google Drive. Nothing is uploaded or
          changed.
        </p>
      </div>
      <ul className="divide-y border-y">
        <Side
          title="My Computer"
          status={local.status}
          description={localText[local.status]}
          failure={local.failure}
          to={ROUTES.scan}
        />
        <Side
          title="Google Drive"
          status={drive.status}
          description={driveText[drive.status]}
          failure={drive.failure && DRIVE_ERROR_MESSAGES[drive.failure]}
          to={ROUTES.drive}
        />
      </ul>
      {hasFailed && (
        <p role="alert" className="flex gap-2.5 px-5 pt-5 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Something went wrong while comparing the files. Your files were not affected.
        </p>
      )}
      <div className="p-5">
        <Button
          disabled={isLocked || local.status !== 'ready' || drive.status !== 'ready'}
          onClick={match}
        >
          {hasFailed ? 'Try Again' : 'Compare Local & Drive'}
        </Button>
      </div>
    </Card>
  )
}
