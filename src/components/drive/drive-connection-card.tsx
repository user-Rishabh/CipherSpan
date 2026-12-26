import { CircleAlert, RefreshCw, ScanSearch } from 'lucide-react'

import type { GoogleAuthState } from '@/adapters/google-drive/google-auth'
import { SIGN_IN_MESSAGES } from '@/components/drive/drive-labels'
import { SourceItem } from '@/components/scanner/source-item'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useFileSources } from '@/hooks/use-file-sources'

const PERMISSIONS_URL = 'https://myaccount.google.com/connections'

interface DriveConnectionCardProps {
  auth: GoogleAuthState
  isScanning: boolean
  hasScanned: boolean
  onConnect: () => void
  onCancelConnect: () => void
  onDisconnect: () => void
  onScan: () => void
}

export function DriveConnectionCard({
  auth,
  isScanning,
  hasScanned,
  onConnect,
  onCancelConnect,
  onDisconnect,
  onScan,
}: DriveConnectionCardProps) {
  const source = useFileSources().find(({ kind }) => kind === 'google-drive')
  const problem = auth.status === 'disconnected' ? auth.problem : null

  return (
    <Card>
      {source && <SourceItem source={source} className="p-5" />}
      {problem && (
        <p role="alert" className="flex gap-2.5 px-5 pb-5 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {SIGN_IN_MESSAGES[problem]}
        </p>
      )}
      {auth.status === 'disconnected' && auth.wasRevoked !== null && (
        <p role="status" className="px-5 pb-5 text-sm text-muted-foreground">
          {auth.wasRevoked ? (
            'Disconnected. Google has withdrawn the permission.'
          ) : (
            <>
              Disconnected here, but Google didn't confirm that the permission was withdrawn. You
              can remove it in{' '}
              <a
                href={PERMISSIONS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
              >
                your Google Account
              </a>
              .
            </>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-b-lg border-t bg-muted/60 p-5">
        {auth.status === 'disconnected' && (
          <>
            <Button onClick={onConnect}>Connect Google Drive</Button>
            <p className="text-sm text-muted-foreground">
              You sign in with Google. CipherSpan never sees your password.
            </p>
          </>
        )}
        {auth.status === 'connecting' && (
          <>
            <Button disabled>Connect Google Drive</Button>
            <Button variant="outline" onClick={onCancelConnect}>
              Cancel
            </Button>
            <p role="status" className="text-sm text-muted-foreground">
              Finish signing in with the Google window.
            </p>
          </>
        )}
        {auth.status === 'expired' && <Button onClick={onConnect}>Connect Again</Button>}
        {auth.status === 'connected' && (
          <Button
            variant={hasScanned ? 'outline' : 'default'}
            onClick={onScan}
            disabled={isScanning}
          >
            {hasScanned ? <RefreshCw aria-hidden /> : <ScanSearch aria-hidden />}
            {hasScanned ? 'Scan Again' : 'Scan Google Drive'}
          </Button>
        )}
        {(auth.status === 'connected' || auth.status === 'expired') && (
          <Button variant="outline" onClick={onDisconnect}>
            Disconnect
          </Button>
        )}
      </div>
    </Card>
  )
}
