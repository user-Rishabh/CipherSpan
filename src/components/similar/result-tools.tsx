import { RotateCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/confirm-button'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { useSimilarImages } from '@/hooks/use-similar-images'

/** What is seldom needed. Closed, so that it doesn't get in the way. */
export function ResultTools() {
  const { find, deleteSaved, isPersistent } = useSimilarImages()
  return (
    <>
      {!isPersistent && (
        <p role="alert" className="text-sm text-destructive">
          This browser didn't save your latest choices. They will be lost when you close or reload
          the page.
        </p>
      )}
      <TechnicalDetails label="More options">
        <p className="max-w-prose leading-relaxed text-muted-foreground">
          For each picture, CipherSpan saves its size and a few numbers about how it looks, so that
          the next check is faster. It also saves what you decide. No pictures and no file names are
          saved, and other accounts can't see it here.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="outline" onClick={find}>
            <RotateCw aria-hidden />
            Compare Again
          </Button>
          <ConfirmButton
            label="Delete What Is Saved"
            confirmLabel="Confirm Delete What Is Saved"
            onConfirm={deleteSaved}
          />
        </div>
      </TechnicalDetails>
    </>
  )
}
