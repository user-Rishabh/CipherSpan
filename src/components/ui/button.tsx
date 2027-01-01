import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 active:scale-[0.99] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:pointer-events-none disabled:bg-secondary disabled:text-muted-foreground disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'bg-primary-strong text-primary-foreground shadow-[0_1px_2px_rgb(36_41_35/0.14),inset_0_1px_0_rgb(255_255_255/0.16)] hover:bg-primary-strong/92',
        outline:
          'border border-input bg-card shadow-[0_1px_1px_rgb(36_41_35/0.03)] hover:border-foreground/20 hover:bg-surface-warm',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        ink: 'bg-ink text-ink-foreground shadow-ink hover:bg-ink/90',
        ghost: 'hover:bg-foreground/5',
      },
      size: {
        default: 'h-9 px-4',
        lg: 'h-11 px-5 text-[0.9375rem]',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}
