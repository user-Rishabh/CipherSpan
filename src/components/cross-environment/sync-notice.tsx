import { CircleAlert } from 'lucide-react'

/** With a synced folder, "two copies" can be one file. No checksum can reveal that. */
export function SyncNotice() {
  return (
    <p role="note" className="flex gap-3 text-sm leading-relaxed text-muted-foreground">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      <span>
        <span className="font-medium text-foreground">
          Do you sync this folder with Google Drive?
        </span>{' '}
        Then the file here and the one in Google Drive are the same file, and removing one also
        removes the other. CipherSpan can't tell. Also keep in mind that the copy in Google Drive
        may be your backup.
      </span>
    </p>
  )
}
