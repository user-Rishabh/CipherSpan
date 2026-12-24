import { Button } from '@/components/ui/button'
import { useStagingContext } from '@/hooks/use-staging'
import type { StagingStatus } from '@/types'

export function StagingActions({ groupId, status }: { groupId: string; status: StagingStatus }) {
  const { staging } = useStagingContext()
  const isExcluded = status === 'excluded'

  return (
    <div className="mt-4 flex flex-wrap gap-3">
      {status === 'staged' ? (
        <Button variant="outline" onClick={() => staging.unstage(groupId)}>
          Undo Staging
        </Button>
      ) : (
        !isExcluded && (
          <Button disabled={status !== 'ready'} onClick={() => staging.stage(groupId)}>
            Stage Group
          </Button>
        )
      )}
      <Button variant="outline" onClick={() => staging.setGroupExcluded(groupId, !isExcluded)}>
        {isExcluded ? 'Include Group' : 'Exclude Group'}
      </Button>
      <Button variant="ghost" onClick={() => staging.reset(groupId)}>
        Reset Choices
      </Button>
    </div>
  )
}
