import {
  CircleAlert,
  CircleCheck,
  CircleSlash,
  Copy,
  Files,
  FolderOpen,
  RotateCw,
} from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { HASH_FAILURE_LABELS } from '@/components/scanner/hash-labels'
import { IssueList } from '@/components/scanner/issue-list'
import { ResultScreen, type Answer } from '@/components/scanner/result-screen'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { useLocalCoverage } from '@/hooks/use-coverage'
import { useDuplicateDetection } from '@/hooks/use-duplicate-detection'
import {
  checkFolderAgain,
  chooseAndCheckFolder,
  compareFiles,
  findDuplicates,
} from '@/hooks/use-find-duplicates'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { useHashing } from '@/hooks/use-hashing'
import { isUnsettled } from '@/core/hashing/reading-plan'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import type { FileNode, FinishedScanStatus } from '@/types'

const files = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

const LINK_BUTTON =
  'cursor-pointer rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40'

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
  const { progress, failures, failureMessage } = useHashing().state
  const { view } = useDuplicateDetection()
  const coverage = useLocalCoverage()
  const { result: similar, status: similarStatus } = useSimilarImages()
  const uncheckedCount = useMemo(() => scannedFiles.filter(isUnsettled).length, [scannedFiles])
  const skipped = useMemo(
    () => scannedFiles.filter(({ hashStatus }) => hashStatus === 'unique-size'),
    [scannedFiles],
  )
  const readCount = scannedFiles.length - uncheckedCount - skipped.length
  // Progress left over from an earlier scan says nothing about this one.
  const isOwnCheck = progress.scanId === scanId
  const own = isOwnCheck ? progress : null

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
      const alike = similar?.sets.reduce((sum, { matches }) => sum + matches.length, 0) ?? 0
      const maybe = similar?.unverified.length ?? 0
      const maybeText =
        maybe > 0
          ? ` ${formatCount(maybe)} more ${maybe === 1 ? 'pair is' : 'pairs are'} maybe similar.`
          : ''
      const resultsButton = (
        <Button asChild>
          <Link to={ROUTES.duplicates}>{copies > 0 ? 'See Duplicates' : 'See Similar Files'}</Link>
        </Button>
      )
      if (copies === 0 && alike === 0 && coverage && !coverage.isComplete) {
        const { compared, notReached } = coverage
        return {
          icon: CircleAlert,
          tone: 'neutral',
          title: notReached > 0 ? 'No duplicates found so far' : "Some files couldn't be checked",
          text:
            compared > 0
              ? `${files(compared)} ${compared === 1 ? 'was' : 'were'} compared, and no copies were found among them. The result is incomplete.${maybeText}`
              : `No file in ${rootName} could be compared.`,
          action: maybe > 0 ? resultsButton : undefined,
        }
      }
      if (copies === 0 && alike === 0) {
        return {
          icon: CircleCheck,
          tone: 'good',
          title: 'No duplicate files found',
          text: `There are no copies in ${rootName}.${maybeText}`,
          action: maybe > 0 ? resultsButton : undefined,
        }
      }
      const found = [
        copies > 0 && `${formatCount(copies)} duplicate`,
        alike > 0 && `${formatCount(alike)} similar`,
      ].filter(Boolean)
      return {
        icon: Files,
        tone: 'found',
        title: `${found.join(' and ')} ${copies + alike === 1 ? 'file' : 'files'} found`,
        text:
          copies > 0
            ? `You could free up to ${formatBytes(recoverableBytes)} in ${rootName}. Nothing has been removed.${maybeText}`
            : coverage?.isComplete
              ? `There are no exact copies in ${rootName}, but some pictures look alike.${maybeText}`
              : `No exact copies were found so far in ${rootName}, but some pictures look alike.${maybeText}`,
        action: resultsButton,
      }
    }
    if (view.status === 'failed') {
      return {
        icon: CircleAlert,
        tone: 'problem',
        title: "Duplicates couldn't be found",
        text: 'Something went wrong while comparing. Your files were not affected.',
        action: <Button onClick={() => void compareFiles()}>Try Again</Button>,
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
              <Button variant="outline" onClick={() => void compareFiles()}>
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

  const answer = getAnswer()
  const hasChecked = isOwnCheck && progress.status !== 'idle'

  return (
    <>
      <ResultScreen
        answer={answer}
        buttons={
          <>
            <Button
              variant={answer.action ? 'outline' : 'default'}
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
          </>
        }
      >
        {(scanFailure || (isOwnCheck && failureMessage)) && (
          <p role="alert" className="mt-3 max-w-xl text-sm text-destructive">
            {scanFailure ?? failureMessage}
          </p>
        )}
        {view.status === 'completed' && skipped.length > 0 && (
          <p className="mt-3 max-w-xl text-sm text-muted-foreground">
            {files(readCount)} {readCount === 1 ? 'was' : 'were'} read in full.{' '}
            {files(skipped.length)} {skipped.length === 1 ? 'was' : 'were'} not read, because no
            other file{' '}
            {coverage?.isComplete
              ? "in this folder has the same size, so there can't be an exact copy here."
              : 'that CipherSpan found has the same size.'}
          </p>
        )}
        {scanStatus === 'completed' && similarStatus === 'cancelled' && (
          <p className="mt-3 max-w-xl text-sm text-muted-foreground">
            You stopped the check of your pictures, so similar ones may be missing.
          </p>
        )}
        {view.status === 'completed' && coverage && coverage.unlisted > 0 && (
          <p className="mt-3 max-w-xl text-sm">
            {formatCount(coverage.unlisted)}{' '}
            {coverage.unlisted === 1 ? 'file or folder' : 'files or folders'} couldn't be opened, so
            there may be copies that CipherSpan didn't see.
          </p>
        )}
        {view.status === 'completed' && coverage && coverage.notReached > 0 && (
          <p className="mt-3 max-w-xl text-sm">
            {files(coverage.notReached)} {coverage.notReached === 1 ? "wasn't" : "weren't"} checked,
            because the check stopped early. There may still be copies.{' '}
            <button type="button" onClick={() => void findDuplicates()} className={LINK_BUTTON}>
              Continue the check
            </button>
          </p>
        )}
        {view.status === 'completed' && coverage && coverage.failed > 0 && (
          <p className="mt-3 max-w-xl text-sm">
            {files(coverage.failed)} couldn't be checked, so{' '}
            {coverage.failed === 1 ? 'it was' : 'they were'} left out. There may still be copies.{' '}
            <button type="button" onClick={() => void findDuplicates()} className={LINK_BUTTON}>
              Try those again
            </button>
          </p>
        )}
      </ResultScreen>

      {(hasChecked || skipped.length > 0) && (
        <Card>
          <div className="p-5">
            <TechnicalDetails label="How your files were compared">
              <p className="mb-3 max-w-prose leading-relaxed text-muted-foreground">
                CipherSpan first compares the sizes. Files of the same size, and all JPG, PNG and
                WebP pictures, are read in full to calculate a SHA-256 and an MD5 hash. Files are
                duplicates only if their size and both hashes match. A file whose size no other file
                has is not read. If you compare the folder with Google Drive, those that could have
                a copy there are read then.
              </p>
              <DetailList
                items={[
                  ['Files hashed', formatCount(own?.filesHashed ?? 0)],
                  ['Not read, only file of its size', formatCount(skipped.length)],
                  [
                    'Data not read',
                    formatBytes(skipped.reduce((sum, { sizeBytes }) => sum + (sizeBytes ?? 0), 0)),
                  ],
                  ['Failed', formatCount(own?.filesFailed ?? 0)],
                  ['Cancelled', formatCount(own?.filesCancelled ?? 0)],
                  ['Not processed', formatCount(own?.filesRemaining ?? 0)],
                  ['Data read', formatBytes(own?.bytesProcessed ?? 0)],
                ]}
              />
              <Button variant="outline" className="mt-4" onClick={() => void findDuplicates(true)}>
                Check Files Again
              </Button>
            </TechnicalDetails>
          </div>
          {own && failures.length > 0 && (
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
