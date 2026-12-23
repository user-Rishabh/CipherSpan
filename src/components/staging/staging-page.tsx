import { Inbox } from 'lucide-react'

import { PageHeader } from '@/components/layout/page-header'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

export function StagingPage() {
  return (
    <>
      <PageHeader
        title="Staging"
        description="A holding area for copies you no longer want. Nothing is removed until you approve it."
      />
      <Card className="mt-8">
        <EmptyState
          icon={Inbox}
          title="Nothing staged"
          description="Extra copies you set aside while reviewing duplicates will wait here for a final check."
        />
      </Card>
    </>
  )
}
