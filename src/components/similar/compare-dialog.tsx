import { Columns2, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { PictureDetails } from '@/components/similar/picture-details'
import type { Region } from '@/core/similarity/image-types'
import type { ImageItem } from '@/core/similarity/similarity-types'
import { useLocalPreview } from '@/hooks/use-file-preview'
import { describePair, type SimilarPair } from '@/lib/similar-list'

const percent = (value: number) => `${value * 100}%`

function Picture({ item, region }: { item: ImageItem; region: Region | null }) {
  const [file] = item.files
  const opened = useLocalPreview(file)
  const [hasFailed, setHasFailed] = useState(false)
  const isShown = opened?.preview.status === 'ready' && opened.url !== null && !hasFailed

  return (
    <div className="flex min-h-40 items-center justify-center rounded-md border bg-background/60 p-2">
      {isShown ? (
        <span className="relative inline-block">
          <img
            src={opened.url ?? undefined}
            alt={file.name}
            onError={() => setHasFailed(true)}
            className="block max-h-[50svh] max-w-full"
          />
          {region && (
            <span
              aria-hidden
              className="pointer-events-none absolute rounded-sm border-2 border-destructive shadow-[0_0_0_1px_rgb(0_0_0/0.6)]"
              style={{
                left: percent(region.x),
                top: percent(region.y),
                width: percent(region.width),
                height: percent(region.height),
              }}
            />
          )}
        </span>
      ) : (
        <p role="status" className="px-4 py-10 text-center text-sm text-muted-foreground">
          {opened ? "This picture can't be shown. Scan the folder again." : 'Opening the picture'}
        </p>
      )}
    </div>
  )
}

/** Both pictures large and next to each other. Only for looking. */
export function CompareButton({ pair, rootName }: { pair: SimilarPair; rootName: string }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isMarked, setIsMarked] = useState(true)
  const { main, item, comparison } = pair
  const { changedRegion, changedArea, crop } = comparison
  // The place is known for the first picture. The second shows the same unless it was cut.
  const canMark = changedRegion !== null && changedArea >= 0.005
  const region = canMark && isMarked ? changedRegion : null

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <Button onClick={() => setIsOpen(true)}>
        <Columns2 aria-hidden />
        Compare
      </Button>
      <DialogContent className="max-w-6xl">
        <div className="flex items-start justify-between gap-4 border-b p-5">
          <div className="min-w-0">
            <DialogTitle className="font-semibold">Compare two pictures</DialogTitle>
            <DialogDescription className="mt-0.5 text-sm text-muted-foreground">
              {describePair(pair).summary} Shown on this device only.
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close comparison">
              <X aria-hidden />
            </Button>
          </DialogClose>
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-2">
          {[main, item].map((picture, index) => (
            <div key={picture.sha256} className="min-w-0">
              <p className="mb-2 text-sm font-medium">{index === 0 ? 'First' : 'Second'}</p>
              <Picture item={picture} region={index === 0 || !crop ? region : null} />
              <PictureDetails item={picture} rootName={rootName} />
            </div>
          ))}
        </div>
        {canMark && (
          <label className="mx-5 mb-5 flex w-fit cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={isMarked}
              onChange={(event) => setIsMarked(event.target.checked)}
              className="size-4 accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
            />
            Mark where they are different
          </label>
        )}
      </DialogContent>
    </Dialog>
  )
}
