import type { ReactNode } from 'react'

import { formatCount } from '@/lib/format'

/** Keeps a long file list out of the way until the user asks for it. */
export function FileListSection({ count, children }: { count: number; children: ReactNode }) {
  // An empty list explains itself, so there is nothing to hide.
  if (count === 0) return children
  return (
    <details>
      <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        See {count === 1 ? 'the file' : `all ${formatCount(count)} files`}
      </summary>
      <div className="mt-4">{children}</div>
    </details>
  )
}
