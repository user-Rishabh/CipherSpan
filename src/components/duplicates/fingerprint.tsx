import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { ChecksumAlgorithm } from '@/types'

type CopyStatus = 'idle' | 'copied' | 'failed'

const COPY_LABELS: Record<CopyStatus, string> = {
  idle: 'Copy',
  copied: 'Copied',
  failed: "Couldn't copy",
}

const ALGORITHM_LABELS: Record<ChecksumAlgorithm, string> = { md5: 'MD5', sha256: 'SHA-256' }

interface FingerprintProps {
  value: string
  algorithm?: ChecksumAlgorithm
  isVerified: boolean
}

export function Fingerprint({ value, algorithm = 'sha256', isVerified }: FingerprintProps) {
  const label = ALGORITHM_LABELS[algorithm]
  const [status, setStatus] = useState<CopyStatus>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 2_000)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          {label} fingerprint{isVerified && ', the same for the full content of every copy'}
        </p>
        <p className="mt-1 font-mono text-[0.8125rem] break-all">{value}</p>
      </div>
      <Button variant="outline" aria-label={`Copy ${label} fingerprint`} onClick={copy}>
        {status === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{COPY_LABELS[status]}</span>
      </Button>
    </div>
  )
}
