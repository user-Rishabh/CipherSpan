import { formatCount } from '@/lib/format'

/** Choices that no longer fit what is there. They are left out, and the user is told. */
export function SkippedGroups({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <p className="px-5 pb-5 text-sm text-destructive">
      {formatCount(count)} {count === 1 ? "choice doesn't" : "choices don't"} fit the latest scan,
      so {count === 1 ? 'it is' : 'they are'} left out. Review those files again.
    </p>
  )
}
