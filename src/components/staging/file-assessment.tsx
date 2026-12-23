import type { CandidateAssessment } from '@/types'

const pointsFormat = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' })

/** How one file scored, so the user can check the recommendation. */
export function FileAssessment({ assessment: { score, evidence } }: { assessment: CandidateAssessment }) {
  return (
    <p className="mt-1.5 leading-relaxed">
      <span className="font-medium tabular-nums">Score {pointsFormat.format(score)}</span>
      {evidence.length === 0 && ': nothing notable about its name, folder or date'}
      {evidence.map(({ category, description, points }) => (
        <span key={category} className="block text-muted-foreground tabular-nums">
          {pointsFormat.format(points)} {description}
        </span>
      ))}
    </p>
  )
}
