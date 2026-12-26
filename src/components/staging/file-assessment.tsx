import type { CandidateAssessment } from '@/types'

const pointsFormat = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })

/** How one file scored, so the user can check the recommendation. */
export function FileAssessment({
  assessment: { score, evidence },
}: {
  assessment: CandidateAssessment
}) {
  return (
    <details className="mt-1.5 leading-relaxed">
      <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40">
        How this copy was rated
      </summary>
      <span className="font-medium tabular-nums">Points: {pointsFormat.format(score)}</span>
      {evidence.length === 0 && ': nothing notable about its name, folder or date'}
      {evidence.map(({ category, description, points }) => (
        <span key={category} className="block text-muted-foreground tabular-nums">
          {pointsFormat.format(points)} {description}
        </span>
      ))}
    </details>
  )
}
