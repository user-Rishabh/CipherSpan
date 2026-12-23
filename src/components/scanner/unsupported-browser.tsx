import { MonitorX } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

const MESSAGES = {
  'unsupported-browser': {
    title: "This browser can't scan folders",
    description:
      "It doesn't support the File System Access API that CipherSpan uses to read folders. Open CipherSpan in Chrome or Edge on a computer.",
  },
  'insecure-context': {
    title: 'Scanning needs a secure connection',
    description:
      'Browsers only allow folder access on secure pages. Open CipherSpan at an https address, or at localhost during development.',
  },
} as const

export function UnsupportedBrowser({ reason }: { reason: keyof typeof MESSAGES }) {
  return (
    <Card>
      <EmptyState icon={MonitorX} {...MESSAGES[reason]} />
    </Card>
  )
}
