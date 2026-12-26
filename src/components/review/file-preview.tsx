import { Eye, X } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FileErrorReason } from '@/core/file-errors'
import { useLocalPreview, type LocalPreview } from '@/hooks/use-file-preview'
import { useScannedFile } from '@/hooks/use-scanned-file'
import { formatBytes } from '@/lib/format'
import type { FileNode, StagingFile } from '@/types'

const FAILURES: Record<FileErrorReason, string> = {
  'permission-denied':
    'CipherSpan may not open this file any more. Choose the folder again on My Computer.',
  'not-found': 'This file has been moved, renamed or deleted since the scan. Scan again.',
  unreadable: "This file can't be opened. Another program may be using it.",
}

function getMessage(preview: LocalPreview): string | null {
  switch (preview.status) {
    case 'ready':
      return null
    case 'unsupported':
      return 'There is no preview for this kind of file. Open it from its folder to check it.'
    case 'too-large':
      return 'This picture is too large for a preview. Open it from its folder to check it.'
    case 'failed':
      return FAILURES[preview.reason]
  }
}

type MediaKind = 'image' | 'pdf' | 'video' | 'audio'

function Media({ kind, url, name }: { kind: MediaKind; url: string; name: string }) {
  const [hasFailed, setHasFailed] = useState(false)
  if (hasFailed) {
    return <Message>The browser can't show this file. It may be damaged.</Message>
  }
  const onError = () => setHasFailed(true)
  switch (kind) {
    case 'image':
      return (
        <img src={url} alt={name} onError={onError} className="mx-auto max-h-[60svh] max-w-full" />
      )
    case 'video':
      return (
        <video
          src={url}
          controls
          preload="metadata"
          onError={onError}
          className="mx-auto max-h-[60svh] max-w-full"
        />
      )
    case 'audio':
      return <audio src={url} controls preload="metadata" onError={onError} className="w-full" />
    case 'pdf':
      return <iframe src={url} title={name} className="h-[60svh] w-full rounded-md bg-card" />
  }
}

function Message({ children }: { children: string }) {
  return (
    <p role="status" className="py-10 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

function PreviewBody({ node }: { node: FileNode }) {
  const opened = useLocalPreview(node)
  if (!opened) return <Message>Opening the file</Message>
  const { preview, url } = opened
  if (preview.status !== 'ready') return <Message>{getMessage(preview) ?? ''}</Message>
  const { content, hasChanged } = preview
  return (
    <>
      {hasChanged && (
        <p role="alert" className="mb-4 text-sm text-destructive">
          This file has changed since the scan. Scan the folder again before you remove anything.
        </p>
      )}
      {content.kind === 'text' ? (
        <>
          <pre
            // Lets the keyboard scroll a long text.
            tabIndex={0}
            className="max-h-[60svh] overflow-auto rounded-md border bg-background/60 p-4 text-[0.8125rem] leading-relaxed whitespace-pre-wrap"
          >
            {content.text}
          </pre>
          {content.isCut && (
            <p className="mt-2 text-sm text-muted-foreground">Only the beginning is shown.</p>
          )}
        </>
      ) : (
        url && <Media kind={content.kind} url={url} name={node.name} />
      )}
    </>
  )
}

/** Shows a file of this computer. It is read here and never uploaded. */
export function FilePreviewButton({ file }: { file: StagingFile }) {
  const node = useScannedFile(file.id)
  const [isOpen, setIsOpen] = useState(false)
  if (node?.origin.kind !== 'local') return null
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <Button
        variant="outline"
        aria-label={`Preview ${file.relativePath}`}
        onClick={() => setIsOpen(true)}
      >
        <Eye aria-hidden />
        Preview
      </Button>
      <DialogContent className="max-w-3xl">
        <div className="flex items-start justify-between gap-4 border-b p-5">
          <div className="min-w-0">
            <DialogTitle className="font-semibold break-words">{file.name}</DialogTitle>
            <DialogDescription className="mt-0.5 text-sm break-words text-muted-foreground">
              {file.relativePath}, {formatBytes(file.sizeBytes)}. Shown on this device only.
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Close preview">
              <X aria-hidden />
            </Button>
          </DialogClose>
        </div>
        <div className="p-5">
          <PreviewBody node={node} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
