import { Download } from 'lucide-react'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { TechnicalDetails } from '@/components/ui/technical-details'
import { generateManifest, MANIFEST_FILE_NAME } from '@/core/staging/manifest-generator'
import { validateManifest } from '@/core/staging/manifest-validator'
import { downloadJson } from '@/lib/download'
import type { StagingSession } from '@/types'

interface ManifestExportProps {
  session: StagingSession
  stagedCount: number
  isCurrent: boolean
}

export function ManifestExport({ session, stagedCount, isCurrent }: ManifestExportProps) {
  const [errors, setErrors] = useState<readonly string[]>([])
  const hintId = useId()

  function exportManifest() {
    const manifest = generateManifest(session, new Date().toISOString(), isCurrent)
    const content = JSON.stringify(manifest, null, 2)
    // Checks the text that is written, not the object it came from.
    const problems = validateManifest(JSON.parse(content))
    setErrors(problems)
    if (problems.length === 0) downloadJson(MANIFEST_FILE_NAME, content)
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={exportManifest}
        disabled={stagedCount === 0}
        aria-describedby={stagedCount === 0 ? hintId : undefined}
      >
        <Download aria-hidden />
        Download My Choices
      </Button>
      {stagedCount === 0 && (
        <p id={hintId} className="order-last basis-full text-sm text-muted-foreground">
          Add something to your removal list first to download your choices.
        </p>
      )}
      {errors.length > 0 && (
        <div role="alert" className="order-last basis-full text-sm text-destructive">
          <p className="font-medium">
            Your choices couldn't be downloaded, because the file didn't pass its checks:
          </p>
          <TechnicalDetails className="mt-2">
            <ul className="list-disc pl-5">
              {errors.slice(0, 5).map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </TechnicalDetails>
        </div>
      )}
    </>
  )
}
