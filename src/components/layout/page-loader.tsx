import { BrandMark } from '@/components/layout/brand-mark'

/** Shown while the first page is loaded. */
export function PageLoader() {
  return (
    <div role="status" className="flex min-h-svh items-center justify-center">
      <BrandMark className="size-9 animate-pulse" />
      <span className="sr-only">Loading CipherSpan</span>
    </div>
  )
}
