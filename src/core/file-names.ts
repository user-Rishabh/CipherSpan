/** Dotfiles such as ".gitignore" have no extension; "a.tar.gz" has "gz". */
export function getExtension(fileName: string): string | null {
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0 || dot === fileName.length - 1) return null
  return fileName.slice(dot + 1).toLowerCase()
}
