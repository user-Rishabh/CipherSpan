import { useState } from 'react'

import { Button } from '@/components/ui/button'

interface ConfirmButtonProps {
  label: string
  confirmLabel: string
  onConfirm: () => void
}

/** Asks for a second click. Moving away from the button cancels it. */
export function ConfirmButton({ label, confirmLabel, onConfirm }: ConfirmButtonProps) {
  const [isArmed, setIsArmed] = useState(false)
  return (
    <Button
      variant="outline"
      className={isArmed ? 'border-destructive text-destructive' : undefined}
      onBlur={() => setIsArmed(false)}
      onClick={() => {
        setIsArmed(!isArmed)
        if (isArmed) onConfirm()
      }}
    >
      <span aria-live="polite">{isArmed ? confirmLabel : label}</span>
    </Button>
  )
}
