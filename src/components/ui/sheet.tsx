import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

export const Sheet = Dialog.Root
export const SheetTrigger = Dialog.Trigger
export const SheetTitle = Dialog.Title

/** Panel that slides in from the left edge. */
export function SheetContent({
  className,
  children,
  ...props
}: ComponentProps<typeof Dialog.Content>) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 animate-fade-in bg-overlay" />
      <Dialog.Content
        data-slot="sheet-content"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] animate-sheet-in bg-sidebar text-sidebar-foreground shadow-xl outline-none',
          className,
        )}
        {...props}
      >
        {children}
        <Dialog.Close className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-md text-foreground outline-none hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/40">
          <X className="size-5" aria-hidden />
          <span className="sr-only">Close menu</span>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  )
}
