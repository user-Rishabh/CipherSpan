import { MAX_ISSUE_DETAILS } from '@/core/scanner/scan-manager'
import type { ScanIssue, ScanIssueReason } from '@/types'

const REASONS: Record<ScanIssueReason, string> = {
  'permission-denied': 'Permission denied',
  'not-found': 'Moved or deleted during the scan',
  unreadable: "Couldn't be read",
  'unsupported-entry': 'Not a regular file',
  'too-deep': 'Nested too deeply',
}

export function ScanIssues({ issues }: { issues: readonly ScanIssue[] }) {
  return (
    <details className="border-t">
      <summary className="cursor-pointer rounded-b-lg px-5 py-4 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/40">
        Show what couldn't be included
      </summary>
      <div className="max-h-72 overflow-y-auto px-5 pb-4">
        <ul className="divide-y text-sm">
          {issues.map((issue) => (
            <li
              key={`${issue.entry}:${issue.path}`}
              className="flex flex-wrap justify-between gap-x-6 py-2"
            >
              <span className="min-w-0 break-all">
                {issue.path}
                {issue.entry === 'directory' && ' (folder)'}
              </span>
              <span className="text-muted-foreground">{REASONS[issue.reason]}</span>
            </li>
          ))}
        </ul>
        {issues.length === MAX_ISSUE_DETAILS && (
          <p className="pt-3 text-sm text-muted-foreground">
            Only the first {MAX_ISSUE_DETAILS} are listed.
          </p>
        )}
      </div>
    </details>
  )
}
