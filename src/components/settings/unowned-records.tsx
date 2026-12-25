import { useEffect, useState } from 'react'

import { ConfirmButton } from '@/components/ui/confirm-button'
import { deleteUnownedRecords, hasUnownedRecords } from '@/hooks/account'

/** Records from earlier versions, which did not note whose they were. */
export function UnownedRecords() {
  const [isShown, setIsShown] = useState(false)
  useEffect(() => {
    void hasUnownedRecords().then(setIsShown)
  }, [])
  if (!isShown) return null
  return (
    <div className="flex flex-col items-start gap-4 border-t p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="font-medium">Records from an earlier version</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          This browser still holds plans and cleanup records that don't say whose they are.
          CipherSpan doesn't show them to anyone.
        </p>
      </div>
      <ConfirmButton
        label="Delete Old Records"
        confirmLabel="Confirm Delete Old Records"
        onConfirm={() => void deleteUnownedRecords().then(() => setIsShown(false))}
      />
    </div>
  )
}
