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
          Undo Staging
        </Button>
      ) : (
        !isExcluded && (
          <Button disabled={status !== 'ready' || isBlocked} onClick={() => staging.stage(groupId)}>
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
