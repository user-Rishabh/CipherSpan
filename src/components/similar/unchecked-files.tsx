import { UNVERIFIED_REASONS } from '@/components/drive/drive-labels'
import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import { IssueList } from '@/components/scanner/issue-list'
import { PROBLEM_LABELS } from '@/components/similar/similar-labels'
import { Card } from '@/components/ui/card'
import { useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { useScannerState } from '@/hooks/use-local-scanner'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { formatCount } from '@/lib/format'

const MAX_LISTED = 200

/** Files that no check, or not every check, could look at. Nothing is left out silently. */
export function UncheckedFiles({ isComplete }: { isComplete: boolean }) {
  const { status, result } = useSimilarImages()
  const { detection } = useDriveDuplicates()
  const files = useScannerState((scan) => scan.files)

  const unread = files.filter(({ hashFailure }) => hashFailure !== null)
  const unreadIds = new Set(unread.map(({ id }) => id))
  const issues = [
    ...unread.map(({ id, relativePath, hashFailure }) => ({
      key: id,
      path: relativePath,
      reason: hashFailure ? HASH_FAILURE_LABELS[hashFailure] : '',
    })),
    ...(result?.skipped ?? [])
      .filter(({ file }) => !unreadIds.has(file.id))
      .map(({ file, problem }) => ({
        key: file.id,
        path: file.relativePath,
        reason: PROBLEM_LABELS[problem],
      })),
    ...(detection.status === 'completed' ? detection.result.unverified : []).map(
      ({ file, reason }) => ({
        key: file.id,
        path: file.relativePath,
        reason: UNVERIFIED_REASONS[reason],
      }),
    ),
  ]
  const wasStopped = status === 'cancelled' || status === 'failed'

  return (
    <>
      {wasStopped && (
        <p role="note" className="text-sm text-muted-foreground">
          {status === 'cancelled'
            ? 'You stopped the check of your pictures, so similar ones may be missing. Scan the folder again to find them.'
            : "Your browser couldn't compare the pictures, so similar ones are missing. Exact copies were found as usual."}
        </p>
      )}
      {issues.length > 0 && (
        <Card className="[&>details]:border-t-0">
          <IssueList
            title={`${formatCount(issues.length)} ${issues.length === 1 ? 'file' : 'files'} couldn't be fully checked`}
            total={issues.length}
            issues={issues.slice(0, MAX_LISTED)}
          />
        </Card>
      )}
      <p className="text-sm text-muted-foreground">
        {isComplete ? 'Every file is' : 'All other files are'} checked for exact copies. If no other
        file has the same size, there can't be one, so CipherSpan doesn't read the file. Pictures on
        this computer are also checked for ones that look alike.
      </p>
    </>
  )
}
