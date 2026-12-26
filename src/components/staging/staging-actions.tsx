import { Button } from '@/components/ui/button'
import { useStagingContext } from '@/hooks/use-staging'
import type { StagingStatus } from '@/types'

interface StagingActionsProps {
  groupId: string
  status: StagingStatus
  /** Set while another plan has staged one of the files. */
  isBlocked: boolean
}

export function StagingActions({ groupId, status, isBlocked }: StagingActionsProps) {
  const { staging } = useStagingContext()
  const isExcluded = status === 'excluded'

  return (
    <div className="mt-4 flex flex-wrap gap-3">
      {status === 'staged' ? (
        <Button variant="outline" onClick={() => staging.unstage(groupId)}>
          Clear Selection
        </Button>
      ) : (
        !isExcluded && (
          <Button disabled={status !== 'ready' || isBlocked} onClick={() => staging.stage(groupId)}>
            Add to Removal List
          </Button>
        )
      )}
      <Button variant="outline" onClick={() => staging.setGroupExcluded(groupId, !isExcluded)}>
        {isExcluded ? 'Review This Group Again' : 'Keep All Copies'}
      </Button>
      <Button variant="ghost" onClick={() => staging.reset(groupId)}>
        Clear Choices
      </Button>
    </div>
  )
}
