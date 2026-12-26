import { CircleAlert, ShieldAlert, ShieldCheck } from 'lucide-react'

import type { GoogleAuthState } from '@/adapters/google-drive/google-auth'
import { SIGN_IN_MESSAGES } from '@/components/drive/drive-labels'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cleanupAuth } from '@/hooks/use-google-drive'

/** Explains the wider permission and asks for it only when the user turns cleanup on. */
export function DriveCleanupAccess({ access }: { access: GoogleAuthState }) {
  if (access.status === 'connected') {
    return (
      <Card className="flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div className="text-sm">
            <h2 className="text-base font-semibold">CipherSpan may move files to Trash</h2>
            <p className="mt-1 max-w-prose leading-relaxed text-muted-foreground">
              For {access.account}, until you turn it off, close the page, or it expires after about
              an hour. Google remembers the permission until you disconnect Google Drive.
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={cleanupAuth.release}>
          Turn Off
        </Button>
      </Card>
    )
  }

  const isConnecting = access.status === 'connecting'
  const message =
    access.status === 'expired'
      ? 'The permission has expired or was withdrawn. Allow it again to continue.'
      : access.status === 'disconnected' && access.problem
        ? access.problem === 'denied'
          ? "You didn't give the permission, so no files can be moved. Scanning works as before."
          : SIGN_IN_MESSAGES[access.problem]
        : null

  return (
    <Card>
      <div className="flex gap-3 p-5 text-sm leading-relaxed">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <h2 className="text-base font-semibold">Allow CipherSpan to move files to Trash</h2>
          <p className="mt-1.5 max-w-prose">
            So far, CipherSpan can only see file details. To move files to Trash, Google will ask
            you to let CipherSpan{' '}
            <strong className="font-semibold">
              see, edit, create and delete all of your Google Drive files
            </strong>
            . Google has no smaller permission for this.
          </p>
          <p className="mt-2 max-w-prose text-muted-foreground">
            CipherSpan uses it only to check the files you select and to move them to Trash. It
            never deletes them permanently.
          </p>
          {message && (
            <p role="alert" className="mt-3 flex gap-2.5 text-destructive">
              <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden />
              {message}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        <Button disabled={isConnecting} onClick={() => void cleanupAuth.connect()}>
          Allow Moving to Trash
        </Button>
        {isConnecting && (
          <>
            <Button variant="outline" onClick={cleanupAuth.cancelConnect}>
              Cancel
            </Button>
            <p role="status" className="text-sm text-muted-foreground">
              Finish in the Google window.
            </p>
          </>
        )}
      </div>
    </Card>
  )
}
