import { CircleCheck } from 'lucide-react'

import { IssueList } from '@/components/scanner/issue-list'
import { PairList } from '@/components/similar/pair-list'
import { ResultTools } from '@/components/similar/result-tools'
import { SimilarFrame } from '@/components/similar/similar-frame'
import { PROBLEM_LABELS } from '@/components/similar/similar-labels'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

const MAX_LISTED = 200

export function UnverifiedPage() {
  return (
    <SimilarFrame description="Pictures that CipherSpan isn't sure about, and pictures it couldn't compare.">
      {({ unverified, skipped }) => (
        <>
          {unverified.length > 0 && <PairList title="Maybe similar" entries={unverified} />}
          {skipped.length > 0 && (
            <Card>
              <IssueList
                title="Pictures that couldn't be compared"
                total={skipped.length}
                issues={skipped.slice(0, MAX_LISTED).map(({ file, problem }) => ({
                  key: file.id,
                  path: file.relativePath,
                  reason: PROBLEM_LABELS[problem],
                }))}
              />
            </Card>
          )}
          {unverified.length + skipped.length === 0 && (
            <Card>
              <EmptyState
                icon={CircleCheck}
                title="Nothing unverified"
                description="Every picture could be compared, and the results are clear."
              />
            </Card>
          )}
          <ResultTools />
        </>
      )}
    </SimilarFrame>
  )
}
