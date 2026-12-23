import { Fingerprint } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatBytes } from '@/lib/format'

interface HashingStartProps {
  totalBytes: number
  onStart: () => void
}

export function HashingStart({ totalBytes, onStart }: HashingStartProps) {
  return (
    <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h2 className="font-semibold">File hashes</h2>
        <p className="mt-1 max-w-xl text-sm leading-relaxed text-pretty text-muted-foreground">
          A hash is a fingerprint of a file's full contents. Calculating them reads all{' '}
          {formatBytes(totalBytes)} on this device, so large folders can take a while.
        </p>
      </div>
      <Button onClick={onStart}>
        <Fingerprint aria-hidden />
        Calculate File Hashes
      </Button>
    </Card>
  )
}
