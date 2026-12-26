import { MonitorX } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'

const MESSAGES = {
  'unsupported-browser': {
    title: "This browser can't scan folders",
    description:
      'Open CipherSpan in Chrome or Edge on a computer to scan a folder. You can still use Google Drive here.',
  },
  'insecure-context': {
    title: 'Scanning needs a secure connection',
    description:
      'Browsers only allow folder access on secure pages. Open CipherSpan at an address that starts with https.',
  },
} as const

export function UnsupportedBrowser({ reason }: { reason: keyof typeof MESSAGES }) {
  return (
    <Card>
      <EmptyState icon={MonitorX} {...MESSAGES[reason]} />
    </Card>
  )
}
