import {
  CircleAlert,
  CircleCheck,
  CircleSlash,
  Copy,
  Files,
  FolderOpen,
  RotateCw,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'

import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import { IssueList } from '@/components/scanner/issue-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import { checkFolderAgain, chooseAndCheckFolder, findDuplicates } from '@/hooks/use-find-duplicates'
import { useFocusOnShow } from '@/hooks/use-focus-on-show'
import { useHashing } from '@/hooks/use-hashing'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'
import type { FileNode, FinishedScanStatus } from '@/types'

const files = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

const TONES = {
  found: 'bg-accent text-accent-foreground',
  good: 'bg-accent text-success',
  neutral: 'bg-secondary text-muted-foreground',
  problem: 'bg-secondary text-destructive',
} as const

interface Answer {
  icon: LucideIcon
  tone: keyof typeof TONES
  title: string
  text: string
  /** The most helpful next step. Without one, choosing another folder is. */
  action?: ReactNode
}

interface CheckResultProps {
  scanId: string
  scanStatus: FinishedScanStatus
  scannedFiles: readonly FileNode[]
  rootName: string
  /** Set while the folder picker is open or files are being removed. */
  locked: boolean
  /** Why the folder couldn't be scanned, or scanned again. */
  scanFailure: string | null
}

/** The last screen: whether duplicates were found, or how to go on if the check stopped. */
export function CheckResult({
  scanId,
  scanStatus,
  scannedFiles,
  rootName,
  locked,
  scanFailure,
}: CheckResultProps) {
  const headingRef = useFocusOnShow<HTMLHeadingElement>()
  const { progress, failures, failureMessage } = useHashing().state
  const { view, detect } = useDuplicateDetection()
  const uncheckedCount = useMemo(
    () => scannedFiles.filter(({ hashStatus }) => hashStatus !== 'hashed').length,
    [scannedFiles],
  )
  // Progress left over from an earlier scan says nothing about this one.
  const isOwnCheck = progress.scanId === scanId

  function getAnswer(): Answer {
    if (scanStatus !== 'completed') {
      const wasStopped = scanStatus === 'cancelled'
      return {
        icon: wasStopped ? CircleSlash : CircleAlert,
        tone: wasStopped ? 'neutral' : 'problem',
        title: wasStopped ? 'You stopped the scan' : 'The scan stopped early',
        text: `CipherSpan had found ${files(scannedFiles.length)} in ${rootName} by then. Scan the folder again to look for duplicates.`,
        action: (
          <Button disabled={locked} onClick={() => void checkFolderAgain()}>
            <RotateCw aria-hidden />
            Scan Again
          </Button>
        ),
      }
    }
    if (scannedFiles.length === 0) {
      return {
        icon: FolderOpen,
        tone: 'neutral',
        title: 'No files to compare',
        text: `CipherSpan found no files it can check in ${rootName}.`,
      }
    }
    if (view.status === 'completed') {
      const { groupCount, duplicateFiles, recoverableBytes } = view.result.totals
      const copies = duplicateFiles - groupCount
      if (copies === 0) {
        return {
          icon: CircleCheck,
          tone: 'good',
          title: 'No duplicate files found',
          text: `Every file that was compared in ${rootName} is different.`,
        }
      }
      return {
        icon: Files,
        tone: 'found',
        title: `${formatCount(copies)} duplicate ${copies === 1 ? 'file' : 'files'} found`,
        text: `You could free up to ${formatBytes(recoverableBytes)} in ${rootName}. Nothing has been removed.`,
        action: (
          <Button asChild>
            <Link to={ROUTES.duplicates}>See Duplicates</Link>
          </Button>
        ),
      }
    }
    if (view.status === 'failed') {
      return {
        icon: CircleAlert,
        tone: 'problem',
        title: "Duplicates couldn't be found",
        text: 'Something went wrong while comparing. Your files were not affected.',
        action: <Button onClick={detect}>Try Again</Button>,
      }
    }
    if (isOwnCheck && (progress.status === 'cancelled' || progress.status === 'failed')) {
      const wasStopped = progress.status === 'cancelled'
      return {
        icon: wasStopped ? CircleSlash : CircleAlert,
        tone: wasStopped ? 'neutral' : 'problem',
        title: wasStopped ? 'You stopped the check' : 'The check stopped early',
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
      icon: Copy,
      tone: 'neutral',
      title: 'Ready to look for duplicates',
      text: `${files(uncheckedCount)} in ${rootName} still to check. Nothing is uploaded.`,
      action: <Button onClick={() => void findDuplicates()}>Find Duplicate Files</Button>,
    }
  }

  const { icon: Icon, tone, title, text, action } = getAnswer()
  const hasChecked = isOwnCheck && progress.status !== 'idle'

  return (
    <>
      <section className="flex min-h-[52svh] flex-col items-center justify-center text-center">
        <title>{`${title} | CipherSpan`}</title>
        <span className={cn('flex size-20 items-center justify-center rounded-full', TONES[tone])}>
          <Icon className="size-9" strokeWidth={1.5} aria-hidden />
        </span>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-6 text-3xl leading-tight font-semibold tracking-[-0.025em] text-balance outline-none sm:text-4xl"
        >
          {title}
        </h1>
        <p className="mt-3 max-w-xl leading-relaxed break-words text-pretty text-muted-foreground">
          {text}
        </p>
        {(scanFailure || (isOwnCheck && failureMessage)) && (
          <p role="alert" className="mt-3 max-w-xl text-sm text-destructive">
            {scanFailure ?? failureMessage}
          </p>
        )}
        {hasChecked && progress.status === 'completed' && uncheckedCount > 0 && (
          <p className="mt-3 max-w-xl text-sm">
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
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {action}
          <Button
            variant={action ? 'outline' : 'default'}
            disabled={locked}
            onClick={() => void chooseAndCheckFolder()}
          >
            <FolderOpen aria-hidden />
            Check Another Folder
          </Button>
          {scanStatus === 'completed' && (
            <Button variant="outline" disabled={locked} onClick={() => void checkFolderAgain()}>
              <RotateCw aria-hidden />
              Scan Again
            </Button>
          )}
        </div>
      </section>

      {hasChecked && (
        <Card>
          <div className="p-5">
            <TechnicalDetails label="How your files were compared">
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
              <Button variant="outline" className="mt-4" onClick={() => void findDuplicates(true)}>
                Check All Files Again
              </Button>
            </TechnicalDetails>
          </div>
          {failures.length > 0 && (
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
      )}
    </>
  )
}
