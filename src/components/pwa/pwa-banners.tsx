import { RefreshCw, WifiOff } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useActivity } from '@/hooks/use-activity'
import { usePwa } from '@/hooks/use-pwa'

/** Non-intrusive notices for offline mode and pending application updates. */
export function PwaBanners() {
  const { isOnline, hasUpdate, applyUpdate } = usePwa()
  const activity = useActivity()

  if (isOnline && !hasUpdate) return null

  return (
    <div className="mb-6 space-y-3">
      {!isOnline && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sheet"
        >
          <WifiOff className="size-4 shrink-0 text-subtle" aria-hidden />
          <p className="text-muted-foreground">
            You are offline. The application shell is available, but Google Drive scans and sign-in
            require an internet connection.
          </p>
        </div>
      )}
      {hasUpdate && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-accent/55 px-4 py-3 text-sm shadow-sheet"
        >
          <div className="flex items-center gap-3">
            <RefreshCw className="size-4 shrink-0 text-primary-strong" aria-hidden />
            <p className="text-foreground">
              {activity
                ? 'An update is ready. Finish the current task before reloading.'
                : 'A new version of CipherSpan is ready.'}
            </p>
          </div>
          <Button size="default" disabled={activity !== null} onClick={applyUpdate}>
            Reload to Update
          </Button>
        </div>
      )}
    </div>
  )
}
