import { CircleAlert, Monitor, LoaderCircle } from 'lucide-react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'

import { DriveConfigError } from '@/components/drive/drive-config-error'
import { SIGN_IN_MESSAGES } from '@/components/drive/drive-labels'
import { Brand } from '@/components/layout/brand-mark'
import { SceneFrame } from '@/components/three/scene-frame'
import { Button } from '@/components/ui/button'
import { SWITCHED_PARAMETER } from '@/hooks/account'
import { useGoogleDrive } from '@/hooks/use-google-drive'
import { useHasSession } from '@/hooks/use-session'
import { HOME_ROUTE, ROUTES } from '@/lib/routes'
import { startAsGuest } from '@/lib/owner'

/** The page the user wanted to open before being sent here. */
function getDestination(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : HOME_ROUTE
}

export function SignInPage() {
  const { auth, configStatus, connect, cancelConnect } = useGoogleDrive()
  const hasSession = useHasSession()
  const { state } = useLocation()
  const isConnecting = auth.status === 'connecting'
  const problem = auth.status === 'disconnected' ? auth.problem : null

  const [parameters] = useSearchParams()
  const hasSwitched = parameters.has(SWITCHED_PARAMETER)

  if (hasSession) return <Navigate to={getDestination(state)} replace />

  return (
    <main className="relative grid min-h-svh lg:grid-cols-[minmax(0,1.15fr)_minmax(28rem,1fr)]">
      <title>Sign in | CipherSpan</title>

      <div className="relative max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:h-72 max-lg:opacity-50">
        <SceneFrame className="absolute inset-0 lg:inset-y-10" />
        <p className="absolute bottom-10 left-12 max-w-xs text-sm leading-relaxed text-muted-foreground max-lg:hidden">
          Files with the same pattern are the same inside, whatever they are called.
        </p>
      </div>

      <div className="relative flex items-center justify-center px-4 py-10 max-lg:pt-40 sm:px-10">
        <div className="w-full max-w-md edge-light rounded-xl border bg-card p-7 sm:p-10">
          <Link
            to={ROUTES.landing}
            className="inline-block rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Brand className="text-lg [&_svg]:size-9" />
          </Link>
          <h1 className="mt-9 text-[1.75rem] leading-tight font-semibold tracking-[-0.025em]">
            Sign in to your files
          </h1>
          <p className="mt-2.5 leading-relaxed text-pretty text-muted-foreground">
            Find files you have more than once, and decide which copy stays.
          </p>

          {hasSwitched && (
            <p
              role="status"
              className="mt-6 rounded-md border bg-muted p-4 text-sm leading-relaxed"
            >
              You chose another Google account, so the previous one was signed out. Continue with
              Google to open CipherSpan with the new account.
            </p>
          )}

          <div className="mt-8">
            {configStatus === 'ready' ? (
              <>
                <Button
                  size="lg"
                  variant="ink"
                  className="w-full"
                  disabled={isConnecting}
                  onClick={connect}
                >
                  {isConnecting && <LoaderCircle className="animate-spin" aria-hidden />}
                  {isConnecting ? 'Waiting for Google' : 'Continue with Google'}
                </Button>
                {isConnecting ? (
                  <p
                    role="status"
                    className="mt-3 flex items-center justify-between gap-3 text-sm text-muted-foreground"
                  >
                    Finish signing in with the Google window.
                    <Button variant="ghost" onClick={cancelConnect}>
                      Cancel
                    </Button>
                  </p>
                ) : (
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    Google will ask you to let CipherSpan see the details of your Drive files, such
                    as names and sizes. It can't open or change them.
                  </p>
                )}
                {problem && (
                  <p role="alert" className="mt-4 flex gap-2.5 text-sm text-destructive">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {SIGN_IN_MESSAGES[problem]}
                  </p>
                )}
              </>
            ) : (
              <DriveConfigError problem={configStatus} />
            )}
          </div>

          <div className="mt-8 border-t pt-6">
            <Button
              size="lg"
              variant="outline"
              className="w-full"
              disabled={isConnecting}
              onClick={startAsGuest}
            >
              <Monitor aria-hidden />
              Use Without an Account
            </Button>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Find duplicates on this computer only. Your choices and activity are kept until you
              close the tab.
            </p>
            <p className="mt-4 text-xs text-muted-foreground">
              By continuing, you can review our{' '}
              <Link
                to={ROUTES.privacy}
                className="font-medium text-primary-strong underline-offset-4 hover:underline"
              >
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
