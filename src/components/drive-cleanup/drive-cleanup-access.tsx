import { CircleAlert, ShieldCheck } from 'lucide-react'

import type { GoogleAuthState } from '@/adapters/google-drive/google-auth'
import { SIGN_IN_MESSAGES } from '@/components/drive/drive-labels'
import { Button } from '@/components/ui/button'
import { cleanupAuth } from '@/hooks/use-google-drive'

/** Explains the wider permission and asks for it only when files are about to go. */
export function DriveCleanupAccess({ access }: { access: GoogleAuthState }) {
  if (access.status === 'connected') {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-5 py-3 text-sm text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
        <p>CipherSpan may move files to Trash, for about an hour or until you close the page.</p>
        <button
          type="button"
          onClick={cleanupAuth.release}
          className="cursor-pointer rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          Turn Off
        </button>
      </div>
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
    <div className="border-t bg-muted/60 p-5 text-sm leading-relaxed">
      <h3 className="font-semibold">First, allow CipherSpan to move files to Trash</h3>
      <p className="mt-1.5 max-w-prose">
        Google will ask you to let CipherSpan{' '}
        <strong className="font-semibold">
          see, edit, create and delete all of your Google Drive files
        </strong>
        . Google has no smaller permission for this. CipherSpan uses it only to check the files
        below and to move them to Trash. It never deletes them permanently.
      </p>
      {message && (
        <p role="alert" className="mt-3 flex gap-2.5 text-destructive">
          <CircleAlert className="mt-1 size-4 shrink-0" aria-hidden />
          {message}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button disabled={isConnecting} onClick={() => void cleanupAuth.connect()}>
          Allow Moving to Trash
        </Button>
        {isConnecting && (
          <>
            <Button variant="outline" onClick={cleanupAuth.cancelConnect}>
              Cancel
            </Button>
            <p role="status" className="text-muted-foreground">
              Finish in the Google window.
            </p>
          </>
        )}
      </div>
    </div>
  )
}
