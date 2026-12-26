import { CircleAlert, CircleCheck, CircleSlash, Cloud, Files, RotateCw } from 'lucide-react'
import { Link } from 'react-router'

import type { GoogleAuthState } from '@/adapters/google-drive/google-auth'
import { DRIVE_ERROR_MESSAGES, SIGN_IN_MESSAGES } from '@/components/drive/drive-labels'
import { ResultScreen, type Answer } from '@/components/scanner/result-screen'
import { Button } from '@/components/ui/button'
import { checkDrive, useDriveDuplicates } from '@/hooks/use-drive-duplicates'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

const files = (count: number) => `${formatCount(count)} ${count === 1 ? 'file' : 'files'}`

interface DriveCheckResultProps {
  auth: GoogleAuthState
  onCancelConnect: () => void
  onDisconnect: () => void
}

/** The last screen for Google Drive: whether duplicates were found, or why not. */
export function DriveCheckResult({ auth, onCancelConnect, onDisconnect }: DriveCheckResultProps) {
  const { scan, detection, detect } = useDriveDuplicates()
  const { progress, failure } = scan
  const { comparable } = progress.filesByClass
  const isComplete = progress.status === 'completed'
  // A new scan may have to sign in first, in Google's own window.
  const isConnecting = auth.status === 'connecting'
  const problem = auth.status === 'disconnected' ? auth.problem : null

  const compareButton = (
    <Button variant={isComplete ? 'default' : 'outline'} onClick={detect}>
      {isComplete ? 'Find Duplicate Files' : 'Compare What Is Ready'}
    </Button>
  )

  function getAnswer(): Answer {
    if (detection.status === 'completed') {
      const { redundantCopies, redundantBytes } = detection.result.totals
      if (redundantCopies > 0) {
        return {
          icon: Files,
          tone: 'found',
          title: `${formatCount(redundantCopies)} duplicate ${redundantCopies === 1 ? 'file' : 'files'} found`,
          text: `You could free up to ${formatBytes(redundantBytes)} in Google Drive. Nothing has been removed.`,
          action: (
            <Button asChild>
              <Link to={ROUTES.duplicates}>See Duplicates</Link>
            </Button>
          ),
        }
      }
      if (comparable > 0) {
        return {
          icon: CircleCheck,
          tone: 'good',
          title: 'No duplicate files found',
          text: 'Every file in Google Drive that could be compared is different.',
        }
      }
    }
    if (detection.status === 'failed') {
      return {
        icon: CircleAlert,
        tone: 'problem',
        title: "Duplicates couldn't be found",
        text: 'Something went wrong while comparing. Your files were not affected.',
        action: <Button onClick={detect}>Try Again</Button>,
      }
    }
    if (!isComplete) {
      const wasStopped = progress.status === 'cancelled'
      return {
        icon: wasStopped ? CircleSlash : CircleAlert,
        tone: wasStopped ? 'neutral' : 'problem',
        title: wasStopped ? 'You stopped the scan' : 'The scan stopped early',
        text: `CipherSpan had found ${files(progress.filesDiscovered)} in Google Drive by then. Scan again to check all of them.`,
        action: comparable > 0 && detection.status === 'idle' ? compareButton : undefined,
      }
    }
    if (comparable === 0) {
      return {
        icon: Cloud,
        tone: 'neutral',
        title: 'No files to compare',
        text:
          progress.filesDiscovered === 0
            ? 'CipherSpan found no files in Google Drive.'
            : `CipherSpan found ${files(progress.filesDiscovered)} in Google Drive, but none that it can compare.`,
      }
    }
    return {
      icon: Files,
      tone: 'neutral',
      title: 'Ready to look for duplicates',
      text: `${files(comparable)} in Google Drive can be compared.`,
      action: compareButton,
    }
  }

  const answer = getAnswer()
  const notCompared = progress.filesDiscovered - comparable
  const scanIsMain = !answer.action || !isComplete

  return (
    <ResultScreen
      answer={answer}
      buttons={
        <>
          <Button
            variant={scanIsMain && detection.status !== 'completed' ? 'default' : 'outline'}
            disabled={isConnecting}
            onClick={() => void checkDrive()}
          >
            <RotateCw aria-hidden />
            Scan Again
          </Button>
          {isConnecting ? (
            <Button variant="outline" onClick={onCancelConnect}>
              Cancel
            </Button>
          ) : (
            <Button variant="outline" onClick={onDisconnect}>
              Disconnect
            </Button>
          )}
        </>
      }
    >
      {detection.status === 'completed' && !isComplete && (
        <p className="mt-3 max-w-xl text-sm">
          The scan didn't finish, so there may be more. Scan again to check everything.
        </p>
      )}
      {detection.status === 'completed' && comparable > 0 && notCompared > 0 && (
        <p className="mt-3 max-w-xl text-sm text-muted-foreground">
          {files(notCompared)} couldn't be compared. This is normal for Google Docs, Sheets and
          Slides.
        </p>
      )}
      {(failure || problem) && (
        <p role="alert" className="mt-3 max-w-xl text-sm text-destructive">
          {problem ? SIGN_IN_MESSAGES[problem] : failure && DRIVE_ERROR_MESSAGES[failure]}
        </p>
      )}
      {isConnecting && (
        <p role="status" className="mt-3 max-w-xl text-sm text-muted-foreground">
          Finish signing in with the Google window.
        </p>
      )}
    </ResultScreen>
  )
}
