import { ExternalLink } from 'lucide-react'

import { cn } from '@/lib/utils'

interface DriveLinkProps {
  name: string
  href: string
  className?: string
}

/** Opens a file on Google's own site. */
export function DriveLink({ name, href, className }: DriveLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${name} in Google Drive`}
      title="Open in Google Drive"
      className={cn(
        'inline-block shrink-0 rounded-sm p-1 text-muted-foreground outline-none hover:text-primary-strong focus-visible:ring-[3px] focus-visible:ring-ring/40',
        className,
      )}
    >
      <ExternalLink className="size-4" aria-hidden />
    </a>
  )
}
