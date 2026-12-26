import { CircleAlert, CircleCheck, CircleSlash, Copy, LoaderCircle } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'

import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import { HashingProgress } from '@/components/scanner/hashing-progress'
import { IssueList } from '@/components/scanner/issue-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { findDuplicates } from '@/hooks/use-find-duplicates'
import { useHashing } from '@/hooks/use-hashing'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { FileNode } from '@/types'

const files = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

interface FindDuplicatesPanelProps {
  scanId: string
  scannedFiles: readonly FileNode[]
  totalBytes: number
}

/** The step after a scan. Reading contents and comparing them look like one action here. */
export function FindDuplicatesPanel({
  scanId,
  scannedFiles,
  totalBytes,
}: FindDuplicatesPanelProps) {
  const { state, cancel } = useHashing()
  const { view, detect } = useDuplicateDetection()
  const { progress, failures, failureMessage } = state
  const uncheckedCount = useMemo(
    () => scannedFiles.filter(({ hashStatus }) => hashStatus !== 'hashed').length,
    [scannedFiles],
  )
  // Progress left over from an earlier scan says nothing about this one.
  const isOwnCheck = progress.scanId === scanId
  const wasStopped = isOwnCheck && (progress.status === 'cancelled' || progress.status === 'failed')

  if (isOwnCheck && (progress.status === 'preparing' || progress.status === 'hashing')) {
    return <HashingProgress progress={progress} onCancel={cancel} />
  }

  function getContent(): { icon: ReactNode; title: string; text: string; action: ReactNode } {
    if (view.status === 'completed') {
      const { groupCount, duplicateFiles, recoverableBytes } = view.result.totals
      const copies = duplicateFiles - groupCount
      return {
        icon: <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />,
        title:
          copies === 0
            ? 'No duplicate files found'
            : `${formatCount(copies)} duplicate ${copies === 1 ? 'file' : 'files'} found`,
        text:
          copies === 0
            ? 'Every file that was compared is different.'
            : `You could free up to ${formatBytes(recoverableBytes)}. Nothing has been removed.`,
        action: copies > 0 && (
          <Button asChild>
            <Link to={ROUTES.duplicates}>See Duplicates</Link>
          </Button>
        ),
      }
    }
    if (view.status === 'detecting') {
      return {
        icon: (
          <LoaderCircle className="mt-0.5 size-5 shrink-0 animate-spin text-primary" aria-hidden />
        ),
        title: 'Comparing files',
        text: 'This usually takes a moment.',
        action: null,
      }
    }
    if (view.status === 'failed') {
      return {
        icon: <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />,
        title: "Duplicates couldn't be found",
        text: 'Something went wrong while comparing. Your files were not affected.',
        action: <Button onClick={detect}>Try Again</Button>,
      }
    }
    if (wasStopped) {
      const hasFailed = progress.status === 'failed'
      return {
        icon: hasFailed ? (
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
        ) : (
          <CircleSlash className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        ),
        title: hasFailed ? 'The check stopped early' : 'You stopped the check',
        text: `${files(uncheckedCount)} still to check. You can continue where it stopped.`,
        action: (
          <>
            <Button onClick={() => void findDuplicates()}>Continue</Button>
            {view.status === 'ready' && (
              <Button variant="outline" onClick={detect}>
                Compare What Is Ready
              </Button>
            )}
          </>
        ),
      }
    }
    return {
      icon: <Copy className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />,
      title: 'Find duplicate files',
      text: `CipherSpan now looks inside your files to find exact copies. It reads ${formatBytes(totalBytes)} on this device, so a large folder can take a while. Nothing is uploaded.`,
      action: <Button onClick={() => void findDuplicates()}>Find Duplicate Files</Button>,
    }
  }

  const { icon, title, text, action } = getContent()
  const hasChecked = isOwnCheck && progress.status !== 'idle'

  return (
    <Card>
      <div className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            {icon}
            <div>
              <h2 role="status" className="font-semibold">
                {title}
              </h2>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
                {text}
              </p>
            </div>
          </div>
          {action && <div className="flex shrink-0 flex-wrap gap-3">{action}</div>}
        </div>
        {isOwnCheck && failureMessage && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {failureMessage}
          </p>
        )}
        {hasChecked && progress.status === 'completed' && uncheckedCount > 0 && (
          <p className="mt-3 text-sm">
            {files(uncheckedCount)} couldn't be checked, so{' '}
            {uncheckedCount === 1 ? 'it was' : 'they were'} left out.{' '}
            <button
              type="button"
              onClick={() => void findDuplicates()}
              className="cursor-pointer rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
            >
              Try those again
            </button>
          </p>
        )}
        {hasChecked && (
          <TechnicalDetails className="mt-4">
            <p className="mb-3 max-w-prose leading-relaxed text-muted-foreground">
              CipherSpan calculates a SHA-256 and an MD5 hash of each file's full contents. Files
              are duplicates only if their size and both hashes match.
            </p>
            <DetailList
              items={[
                ['Files hashed', formatCount(progress.filesHashed)],
                ['Failed', formatCount(progress.filesFailed)],
                ['Cancelled', formatCount(progress.filesCancelled)],
                ['Not processed', formatCount(progress.filesRemaining)],
                ['Data read', formatBytes(progress.bytesProcessed)],
              ]}
            />
            <Button
              variant="outline"
              className="mt-4"
              disabled={view.status === 'detecting'}
              onClick={() => void findDuplicates(true)}
            >
              Check All Files Again
            </Button>
          </TechnicalDetails>
        )}
      </div>
      {isOwnCheck && failures.length > 0 && (
        <IssueList
          title="Files that couldn't be checked"
          total={progress.filesFailed}
          issues={failures.map(({ path, reason }) => ({
            key: path,
            path,
            reason: HASH_FAILURE_LABELS[reason],
          }))}
        />
      )}
    </Card>
  )
}
