import { Images } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { CategoryTabs } from '@/components/duplicates/category-tabs'
import { PageHeader } from '@/components/layout/page-header'
import { LoadingScreen, MINIMUM_LOADING_MS } from '@/components/scanner/loading-screen'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import type { SimilarImagesResult, SimilarityStep } from '@/core/similarity/similarity-types'
import { useMinimumVisible } from '@/hooks/use-minimum-visible'
import { useSimilarImages } from '@/hooks/use-similar-images'
import { formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'

const STEPS = [
  'Looking at your pictures',
  'Finding ones that look alike',
  'Checking the differences',
]
const STEP_INDEX: Record<SimilarityStep, number> = { reading: 0, matching: 1, comparing: 2 }

const pictures = (count: number) => `${formatCount(count)} ${count === 1 ? 'picture' : 'pictures'}`

interface SimilarFrameProps {
  description: string
  children: (result: SimilarImagesResult) => ReactNode
}

/** Everything before the result, for the pages that show a part of it. */
export function SimilarFrame({ description, children }: SimilarFrameProps) {
  const { status, runId, progress, result, imageCount, hasHashes, find, cancel } =
    useSimilarImages()
  const isRunning = status === 'running'
  const isShown = useMinimumVisible(isRunning, runId, MINIMUM_LOADING_MS)

  if (isRunning || (isShown && status === 'completed')) {
    const { step, done, total } = progress
    const hasTotal = step !== 'matching' && total > 0
    return (
      <LoadingScreen
        icon={Images}
        title="Comparing your pictures"
        detail={hasTotal ? `${formatCount(done)} of ${pictures(total)}` : pictures(total)}
        percent={hasTotal ? Math.floor((done / total) * 100) : null}
        steps={STEPS}
        currentIndex={STEP_INDEX[step]}
        note="This happens on your device, and nothing is uploaded. You can use other pages meanwhile."
        onStop={isRunning ? cancel : null}
      />
    )
  }

  function getContent(): ReactNode {
    if (status === 'completed' && result) return children(result)
    if (!hasHashes) {
      return (
        <EmptyState
          icon={Images}
          title="Check a folder first"
          description="Choose a folder on this computer. After that, you can look for pictures in it that look alike."
          action={
            <Button asChild>
              <Link to={ROUTES.scan}>Open My Computer</Link>
            </Button>
          }
        />
      )
    }
    if (imageCount === 0) {
      return (
        <EmptyState
          icon={Images}
          title="No pictures to compare"
          description="CipherSpan can compare JPG, PNG and WebP pictures. The folder you scanned has none."
          action={
            <Button asChild variant="outline">
              <Link to={ROUTES.scan}>Open My Computer</Link>
            </Button>
          }
        />
      )
    }
    const texts = {
      cancelled: {
        title: 'You stopped the check',
        text: 'What was read so far is remembered, so the next check is faster.',
      },
      failed: {
        title: "The pictures couldn't be compared",
        text: "Your browser couldn't open pictures. Close other tabs or reload the page, then try again. Your files were not affected.",
      },
    }
    const { title, text } =
      status === 'cancelled' || status === 'failed'
        ? texts[status]
        : {
            title: `Compare ${pictures(imageCount)}`,
            text: 'CipherSpan looks for pictures that show the same thing, even if they were resized, saved again or slightly edited.',
          }
    return (
      <div role={status === 'failed' ? 'alert' : undefined}>
        <EmptyState
          icon={Images}
          title={title}
          description={text}
          action={
            <Button size="lg" onClick={find}>
              {status === 'idle' ? 'Find Similar Images' : 'Try Again'}
            </Button>
          }
        />
      </div>
    )
  }

  const content = getContent()
  return (
    <>
      <PageHeader title="Duplicates" documentTitle="Similar Images" description={description} />
      <CategoryTabs />
      <div className="mt-8 space-y-6">
        {status === 'completed' && result ? content : <Card>{content}</Card>}
      </div>
    </>
  )
}
