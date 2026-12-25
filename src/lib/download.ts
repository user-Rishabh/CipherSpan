/** Offers text to the user as a file, through the browser's normal download. */
export function downloadJson(fileName: string, content: string): void {
  download(fileName, new Blob([content], { type: 'application/json' }))
}

export function downloadCsv(fileName: string, content: string): void {
  // The mark at the start tells Excel that the text is UTF-8.
  download(fileName, new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }))
}

function download(fileName: string, content: Blob): void {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
