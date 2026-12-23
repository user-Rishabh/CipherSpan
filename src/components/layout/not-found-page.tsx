import { FileQuestion } from 'lucide-react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ROUTES } from '@/lib/routes'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" description="This address doesn't match any page." />
      <Card className="mt-8">
        <EmptyState
          icon={FileQuestion}
          title="Nothing here"
          description="Check the address, or go back to the overview."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.overview}>Go to Overview</Link>
            </Button>
          }
        />
      </Card>
    </>
  )
}
