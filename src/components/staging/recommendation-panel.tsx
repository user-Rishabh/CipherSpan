import { CircleAlert } from 'lucide-react'

import { FileAssessment } from '@/components/staging/file-assessment'
import { CONFIDENCE_LABELS } from '@/components/staging/recommendation-labels'
import { TechnicalDetails } from '@/components/ui/technical-details'
import type { StagingGroup } from '@/types'

/** What to watch out for stays visible. The reasons for the suggestion open on request. */
export function RecommendationPanel({ group: { recommendation, files } }: { group: StagingGroup }) {
  if (!recommendation) return null
  const { fileId, confidence, reasons, cautions, candidates } = recommendation

  return (
    <>
      {cautions.map((caution) => (
        <p key={caution} className="mt-4 flex gap-2.5 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          {caution}
        </p>
      ))}
      <TechnicalDetails
        label={fileId ? 'Why is this the best copy?' : 'Why is there no best copy?'}
        className="mt-4"
      >
        <p className="font-medium">{CONFIDENCE_LABELS[confidence]}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <p className="mt-3 text-muted-foreground">
          This is only a suggestion, based on names, folders and dates. It can't tell which file is
          the original.
        </p>
        <ul className="mt-4 space-y-3 border-t pt-4">
          {candidates.map((candidate) => (
            <li key={candidate.fileId}>
              <span className="break-words">
                {files.find(({ id }) => id === candidate.fileId)?.relativePath}
              </span>
              <FileAssessment assessment={candidate} />
            </li>
          ))}
        </ul>
      </TechnicalDetails>
    </>
  )
}
