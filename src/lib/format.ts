const countFormat = new Intl.NumberFormat()
const sizeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const BYTE_UNITS = ['bytes', 'KB', 'MB', 'GB', 'TB'] as const

export function formatCount(value: number): string {
  return countFormat.format(value)
}

/** Uses 1024-byte steps, matching the sizes Windows Explorer shows. */
export function formatBytes(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${sizeFormat.format(value)} ${BYTE_UNITS[unit] ?? 'bytes'}`
}

export function formatDateTime(iso: string): string {
  return dateFormat.format(new Date(iso))
}
