import { useOwner } from '@/hooks/use-session'

/** Says whose records are listed, and what becomes of them. */
export function HistoryScope() {
  const owner = useOwner()
  if (!owner) return null
  return (
    <p role="note" className="text-sm leading-relaxed text-muted-foreground">
      {owner.kind === 'google' ? (
        <>
          Only activity of{' '}
          <span className="font-medium break-all text-foreground">
            {owner.email ?? 'your Google account'}
          </span>{' '}
          in this browser is shown. Other accounts can't see it here.
        </>
      ) : (
        'You are using CipherSpan without an account. Your activity belongs to this tab only and is gone after you sign out or close the tab. Connect Google Drive to keep it with your account.'
      )}
    </p>
  )
}
