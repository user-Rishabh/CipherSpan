import { CircleAlert } from 'lucide-react'

import { Card } from '@/components/ui/card'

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
        <h2 className="text-base font-semibold">Google Drive is not configured</h2>
        <p className="mt-1.5 max-w-prose">
          The environment variable{' '}
          <code className="font-mono break-all">VITE_GOOGLE_CLIENT_ID</code> {PROBLEMS[problem]}
        </p>
        <p className="mt-2 max-w-prose text-muted-foreground">
          This is a setting for whoever runs CipherSpan. If you are only using the app, there is
          nothing for you to enter. If you run it, follow “Google Drive setup” in the README, then
          restart the development server or build the app again. Local files work as usual.
        </p>
      </div>
    </Card>
  )
}
