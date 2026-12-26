/** How a file can be shown. The browser gets the type from here, never from the file itself. */
export type PreviewFormat =
  { kind: 'image' | 'pdf' | 'video' | 'audio'; mimeType: string } | { kind: 'text' }

const IMAGES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
}
const VIDEOS: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
}
const AUDIO: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
}
/** Shown as plain letters, so nothing in them can run. */
const TEXT = new Set(['txt', 'md', 'csv', 'tsv', 'json', 'log', 'xml', 'yml', 'yaml', 'ini'])

/** Null for types that a browser can't show safely, such as web pages, programs and SVG. */
export function getPreviewFormat(extension: string | null): PreviewFormat | null {
  if (extension === null) return null
  const image = IMAGES[extension]
  if (image) return { kind: 'image', mimeType: image }
  const video = VIDEOS[extension]
  if (video) return { kind: 'video', mimeType: video }
  const audio = AUDIO[extension]
  if (audio) return { kind: 'audio', mimeType: audio }
  if (extension === 'pdf') return { kind: 'pdf', mimeType: 'application/pdf' }
  return TEXT.has(extension) ? { kind: 'text' } : null
}
