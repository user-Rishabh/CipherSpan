const countFormat = new Intl.NumberFormat()
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const BYTE_UNITS = ['KB', 'MB', 'GB', 'TB'] as const

export function formatCount(value: number): string {
  return countFormat.format(value)
}

/** Uses 1024-byte steps, matching the sizes Windows Explorer shows. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${countFormat.format(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`

  let value = bytes / 1024
  let unit = 0
  // 1023.95 would round up to "1,024 KB", so move to the next unit from there.
  while (value >= 1023.95 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${sizeFormat.format(value)} ${BYTE_UNITS[unit] ?? 'KB'}`
}

/** Clock style: "1:05", or "1:02:05" from one hour. */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor(totalSeconds / 60) % 60
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`
}

export function formatDateTime(iso: string): string {
  return dateFormat.format(new Date(iso))
}
