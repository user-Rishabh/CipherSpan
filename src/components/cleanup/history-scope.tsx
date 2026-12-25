import { useOwner } from '@/hooks/use-session'

/** Says whose records are listed, and what becomes of them. */
export function HistoryScope() {
  const owner = useOwner()
  if (!owner) return null
  return (
    <p role="note" className="text-sm leading-relaxed text-muted-foreground">
      {owner.kind === 'google' ? (
        <>
          Only cleanups by{' '}
          <span className="font-medium break-all text-foreground">
            {owner.email ?? 'your Google account'}
          </span>{' '}
          in this browser are listed. Other accounts can't see them here.
        </>
      ) : (
        "You are using CipherSpan without an account. This history belongs to this tab only: it can't be opened again after you sign out or close the tab. Connect Google Drive to keep it with your account."
      )}
    </p>
  )
}
