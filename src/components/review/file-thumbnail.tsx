import {
  File,
  FileArchive,
  FileAudio,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'

import { getExtension } from '@/core/file-names'
import { useThumbnail } from '@/hooks/use-file-preview'
import { cn } from '@/lib/utils'
import type { StagingFile } from '@/types'

const ICONS: readonly (readonly [LucideIcon, ReadonlySet<string>])[] = [
  [
    FileImage,
    new Set('jpg jpeg png gif webp avif bmp svg heic heif tif tiff psd raw cr2 nef'.split(' ')),
  ],
  [FileVideo, new Set('mp4 m4v mov webm mkv avi wmv mpg mpeg 3gp'.split(' '))],
  [FileAudio, new Set('mp3 m4a wav ogg flac aac wma opus'.split(' '))],
  [FileSpreadsheet, new Set('xls xlsx csv tsv ods numbers'.split(' '))],
  [FileText, new Set('pdf doc docx txt md rtf odt ppt pptx odp pages key epub'.split(' '))],
  [FileArchive, new Set('zip rar 7z tar gz bz2 xz iso dmg'.split(' '))],
]

function FileIcon({ name, className }: { name: string; className?: string }) {
  const extension = getExtension(name)
  const Icon = ICONS.find(([, known]) => extension !== null && known.has(extension))?.[0] ?? File
  return <Icon className={className} aria-hidden />
}

interface FileThumbnailProps {
  file: Pick<StagingFile, 'id' | 'name'>
  className?: string
}

/** A small picture of the file, or an icon for its type. The file's name is always next to it. */
export function FileThumbnail({ file, className }: FileThumbnailProps) {
  const picture = useThumbnail(file.id)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return (
    <span
      className={cn(
        'flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-secondary',
        className,
      )}
    >
      {picture && picture !== failedUrl ? (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          // Google should not learn which page asked for the picture.
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(picture)}
          className="size-full object-cover"
        />
      ) : (
        <FileIcon name={file.name} className="size-5 text-muted-foreground" />
      )}
    </span>
  )
}
