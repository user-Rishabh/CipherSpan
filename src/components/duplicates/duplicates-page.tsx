import { Copy } from 'lucide-react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ROUTES } from '@/lib/routes'

export function DuplicatesPage() {
  return (
    <>
      <PageHeader
        title="Duplicates"
        description="Review sets of identical files and choose the copy to keep in each one."
      />
      <Card className="mt-8">
        <EmptyState
          icon={Copy}
          title="No duplicates to review"
          description="CipherSpan can't match files yet. You can scan a folder and calculate its file hashes now."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.scan}>Go to Scan Files</Link>
            </Button>
          }
        />
      </Card>
    </>
  )
}
