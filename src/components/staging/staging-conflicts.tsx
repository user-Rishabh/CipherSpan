import { CircleAlert } from 'lucide-react'
import { Link } from 'react-router'

import type { StagingConflict } from '@/core/staging/staging-conflicts'
import { formatCount } from '@/lib/format'
import { PLAN_LABELS, PLAN_ROUTES } from '@/lib/staging-list'

const MAX_LISTED = 5

/** Explains why a group cannot be staged: one of its files is part of another plan already. */
export function StagingConflicts({ conflicts }: { conflicts: readonly StagingConflict[] }) {
  if (conflicts.length === 0) return null
  return (
    <div role="status" className="mt-4 flex gap-2.5 text-sm text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p>
          This group can't be staged, because another plan already uses{' '}
          {conflicts.length === 1 ? 'one of its files' : 'some of its files'}. Undo the staging
          there, or change your choice here.
        </p>
        <ul className="mt-1 space-y-1">
          {conflicts.slice(0, MAX_LISTED).map(({ file, source, role }) => (
            <li key={file.id} className="break-words">
              {file.relativePath}: {role === 'kept' ? 'the copy to keep' : 'proposed for removal'}{' '}
              in{' '}
              <Link
                to={PLAN_ROUTES[source]}
                className="rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                {PLAN_LABELS[source]}
              </Link>
            </li>
          ))}
          {conflicts.length > MAX_LISTED && (
            <li>and {formatCount(conflicts.length - MAX_LISTED)} more</li>
          )}
        </ul>
      </div>
    </div>
  )
}
