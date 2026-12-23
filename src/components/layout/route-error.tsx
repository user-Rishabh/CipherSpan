import { CircleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

/** React Router logs the underlying error to the console. */
export function RouteError() {
  return (
    <Card role="alert" className="mx-auto max-w-2xl">
      <title>Something went wrong | CipherSpan</title>
      <EmptyState
        icon={CircleAlert}
        title="This page couldn't be displayed"
        description="Your files were not affected. Reload the page to try again."
        action={<Button onClick={() => window.location.reload()}>Reload page</Button>}
      />
    </Card>
  )
}
