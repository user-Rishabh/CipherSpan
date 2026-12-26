import { useEffect, useState } from 'react'

import {
  getLocalThumbnail,
  openLocalPreview,
  type LocalPreview,
} from '@/adapters/local/local-preview'
import { useScannedFile } from '@/hooks/use-scanned-file'
import type { FileNode } from '@/types'

export type { LocalPreview }

/** A small picture of a scanned file. Null while it loads, or if there is none. */
export function useThumbnail(fileId: string): string | null {
  const node = useScannedFile(fileId)
  const [picture, setPicture] = useState<{ node: FileNode; url: string | null } | null>(null)
  useEffect(() => {
    if (node?.origin.kind !== 'local') return
    let isWanted = true
    void getLocalThumbnail(node).then((url) => {
      if (isWanted) setPicture({ node, url })
    })
    return () => {
      isWanted = false
    }
  }, [node])

  if (node?.origin.kind === 'google-drive') return node.origin.thumbnailLink
  return node !== null && picture?.node === node ? picture.url : null
}

/**
 * Opens a file of this computer for viewing. Null while it loads. `url` leads to the file in
 * this browser, for everything but text, and stops working when the preview closes.
 */
export function useLocalPreview(node: FileNode) {
  const [opened, setOpened] = useState<{ preview: LocalPreview; url: string | null } | null>(null)
  useEffect(() => {
    let isWanted = true
    let url: string | null = null
    void openLocalPreview(node).then((preview) => {
      if (!isWanted) return
      if (preview.status === 'ready' && preview.content.kind !== 'text') {
        url = URL.createObjectURL(preview.content.blob)
      }
      setOpened({ preview, url })
    })
    return () => {
      isWanted = false
      if (url !== null) URL.revokeObjectURL(url)
    }
  }, [node])
  return opened
}
