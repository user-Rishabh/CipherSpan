import { PLACE_LABEL } from '@/components/similar/similar-labels'
import type { ImageItem } from '@/core/similarity/similarity-types'
import { getLocation } from '@/lib/file-list'
import { formatBytes, formatCount, formatDateTime } from '@/lib/format'
import { FORMAT_LABELS } from '@/lib/similar-list'

/** What is known about one picture, next to it. */
export function PictureDetails({ item, rootName }: { item: ImageItem; rootName: string }) {
  const [file] = item.files
  const { format, width, height } = item.fingerprint
  const exactCopies = item.files.length - 1
  return (
    <div className="mt-3 min-w-0 text-sm">
      <p className="font-medium break-words">{file.name}</p>
      <p className="mt-0.5 break-words text-muted-foreground">
        {PLACE_LABEL}, in {getLocation(file) || rootName}
      </p>
      <p className="mt-0.5 text-muted-foreground tabular-nums">
        {FORMAT_LABELS[format]}, {width} × {height}, {formatBytes(file.sizeBytes ?? 0)}
      </p>
      {file.modifiedAt && (
        <p className="mt-0.5 text-muted-foreground">Modified {formatDateTime(file.modifiedAt)}</p>
      )}
      {exactCopies > 0 && (
        <p className="mt-0.5 text-muted-foreground">
          {exactCopies === 1
            ? 'There is also 1 exact copy of it'
            : `There are also ${formatCount(exactCopies)} exact copies of it`}
        </p>
      )}
    </div>
  )
}
