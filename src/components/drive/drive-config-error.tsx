import { CircleAlert } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { TechnicalDetails } from '@/components/ui/technical-details'

const PROBLEMS = {
  missing: 'is not set.',
  invalid:
    'is not a Google client ID. It should end in .apps.googleusercontent.com. If you entered a client secret, remove it and create a new one, because this value becomes part of the public app.',
}

export function DriveConfigError({ problem }: { problem: keyof typeof PROBLEMS }) {
  return (
    <Card role="alert" className="flex gap-3 p-5">
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0 text-sm leading-relaxed">
        <h2 className="text-base font-semibold">Google Drive isn't available yet</h2>
        <p className="mt-1.5 max-w-prose">
          CipherSpan hasn't been set up for Google Drive. You can still find duplicates on this
          computer.
        </p>
        <TechnicalDetails label="For whoever runs CipherSpan" className="mt-3">
          <p className="max-w-prose">
            The environment variable{' '}
            <code className="font-mono break-all">VITE_GOOGLE_CLIENT_ID</code> {PROBLEMS[problem]}
          </p>
          <p className="mt-2 max-w-prose text-muted-foreground">
            Follow “Google Drive setup” in the README, then restart the development server or build
            the app again.
          </p>
        </TechnicalDetails>
      </div>
    </Card>
  )
}
