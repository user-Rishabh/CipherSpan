import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'

type CopyStatus = 'idle' | 'copied' | 'failed'

const COPY_LABELS: Record<CopyStatus, string> = {
  idle: 'Copy',
  copied: 'Copied',
  failed: "Couldn't copy",
}

export function Fingerprint({ sha256, isVerified }: { sha256: string; isVerified: boolean }) {
  const [status, setStatus] = useState<CopyStatus>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 2_000)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(sha256)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">
          SHA-256 fingerprint{isVerified && ', verified against the full content of every copy'}
        </p>
        <p className="mt-1 font-mono text-[0.8125rem] break-all">{sha256}</p>
      </div>
      <Button variant="outline" aria-label="Copy SHA-256 fingerprint" onClick={copy}>
        {status === 'copied' ? <Check aria-hidden /> : <Copy aria-hidden />}
        <span aria-live="polite">{COPY_LABELS[status]}</span>
      </Button>
    </div>
  )
}
