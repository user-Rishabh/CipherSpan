import { CircleAlert, CircleCheck } from 'lucide-react'

export function MatchBadge({ isVerified }: { isVerified: boolean }) {
  return isVerified ? (
    <span
      title="Everything inside these files is the same"
      className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-success"
    >
      <CircleCheck className="size-4" aria-hidden />
      Exact match
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap text-destructive">
      <CircleAlert className="size-4" aria-hidden />
      Match not confirmed
    </span>
  )
}
