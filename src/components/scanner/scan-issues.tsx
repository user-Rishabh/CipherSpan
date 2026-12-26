import { IssueList } from '@/components/scanner/issue-list'
import type { ScanIssue, ScanIssueReason } from '@/types'

const REASONS: Record<ScanIssueReason, string> = {
  'permission-denied': "Your computer didn't allow access",
  'not-found': 'Moved or deleted during the scan',
  unreadable: "Couldn't be read",
  'unsupported-entry': 'Not an ordinary file',
  'too-deep': 'Inside too many folders',
}

export function ScanIssues({ issues, total }: { issues: readonly ScanIssue[]; total: number }) {
  return (
    <IssueList
      title="Files and folders that couldn't be included"
      total={total}
      issues={issues.map(({ entry, path, reason }) => ({
        key: `${entry}:${path}`,
        path: entry === 'directory' ? `${path} (folder)` : path,
        reason: REASONS[reason],
      }))}
    />
  )
}
