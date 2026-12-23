import { IssueList } from '@/components/scanner/issue-list'
import type { ScanIssue, ScanIssueReason } from '@/types'

const REASONS: Record<ScanIssueReason, string> = {
  'permission-denied': 'Permission denied',
  'not-found': 'Moved or deleted during the scan',
  unreadable: "Couldn't be read",
  'unsupported-entry': 'Not a regular file',
  'too-deep': 'Nested too deeply',
}

export function ScanIssues({ issues, total }: { issues: readonly ScanIssue[]; total: number }) {
  return (
    <IssueList
      title="Show what couldn't be included"
      total={total}
      issues={issues.map(({ entry, path, reason }) => ({
        key: `${entry}:${path}`,
        path: entry === 'directory' ? `${path} (folder)` : path,
        reason: REASONS[reason],
      }))}
    />
  )
}
