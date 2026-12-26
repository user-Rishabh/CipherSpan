import { getExtension } from '@/core/file-names'

export type FileKind = 'picture' | 'document' | 'other'

const PICTURES = new Set(
  'jpg jpeg png webp gif bmp tif tiff heic heif avif svg ico psd raw cr2 nef dng'.split(' '),
)
const DOCUMENTS = new Set(
  'pdf doc docx txt md rtf odt csv tsv xls xlsx ods ppt pptx odp epub pages numbers key'.split(' '),
)

export function getFileKind(name: string): FileKind {
  const extension = getExtension(name) ?? ''
  if (PICTURES.has(extension)) return 'picture'
  return DOCUMENTS.has(extension) ? 'document' : 'other'
}
