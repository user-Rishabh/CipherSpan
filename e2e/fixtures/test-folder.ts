import type { Page } from '@playwright/test'

/** A picture that the browser draws. The same seed always gives the same picture. */
export interface Picture {
  seed: number
  width: number
  height: number
  type: 'image/jpeg' | 'image/png' | 'image/webp'
}

/** Paths such as `Work/report.txt`, with what is in the files. */
export type FolderContent = Record<string, string | Buffer | Picture>

/**
 * When something happens to a file. The app opens every file once to list it, and again to read it.
 * A file that needs no reading is opened only once.
 */
export type OpenedFor = 'listing' | 'reading'

/** `remove-unnoticed` claims to have worked, although the file is still there. */
export type BrokenChange = 'rename' | 'remove' | 'remove-unnoticed'

/** What the page keeps about files, by name. Names have to be unique in a folder for this. */
interface FileControl {
  opens: Map<string, number>
  faults: Map<string, { from: number; error: string }>
  holds: Map<string, { from: number; released: Promise<void>; release: () => void }>
  /** Files whose content never arrives. Known to workers that start later. */
  silent: Set<string>
  /** What the browser fails to do with a file, although it was asked to. */
  broken: Map<string, BrokenChange>
  /** Whether the browser lets the app change the folder. */
  mayChange: boolean
}
declare global {
  interface Window {
    testFiles: FileControl
  }
}

const FIRST_OPEN: Record<OpenedFor, number> = { listing: 1, reading: 2 }

type Prepared = [path: string, content: { base64: string } | { picture: Picture }]

/**
 * A folder with real files for one test. It is in the private storage that Chromium keeps for a
 * page, so it has no path on the disk, no test can see the folder of another, and Chromium
 * deletes it together with the test's browser session. It can never be a folder of a person.
 *
 * Chromium's own window for choosing a folder can't be operated by a test. So the app gets this
 * folder instead, as the same kind of object.
 */
export class TestFolder {
  readonly #page: Page
  readonly name: string

  constructor(page: Page, name = 'Test Folder') {
    this.#page = page
    this.name = name
  }

  /** Makes the app's next choice of a folder return this one. */
  async install(): Promise<void> {
    await this.#page.addInitScript((name) => {
      window.showDirectoryPicker = async () => {
        const storage = await navigator.storage.getDirectory()
        return storage.getDirectoryHandle(name, { create: true })
      }
    }, this.name)
    await this.#page.addInitScript(controlFiles)
  }

  /** Makes the browser refuse a file from then on, as Windows does for a protected one. */
  async refuse(name: string, when: OpenedFor): Promise<void> {
    await this.#page.evaluate(
      ([file, from]) => window.testFiles.faults.set(file, { from, error: 'NotAllowedError' }),
      [name, FIRST_OPEN[when]] as const,
    )
  }

  /** Makes the browser refuse a file the next time it is opened, whatever for. */
  async refuseFromNow(name: string): Promise<void> {
    await this.#page.evaluate((file) => {
      const from = (window.testFiles.opens.get(file) ?? 0) + 1
      window.testFiles.faults.set(file, { from, error: 'NotAllowedError' })
    }, name)
  }

  /** Makes a change of a file fail, as for one that another program is using. */
  async breakChange(name: string, change: BrokenChange): Promise<void> {
    await this.#page.evaluate(([file, kind]) => window.testFiles.broken.set(file, kind), [
      name,
      change,
    ] as const)
  }

  /** Answers no when the browser asks whether the app may change the folder. */
  async denyChanges(): Promise<void> {
    await this.#page.evaluate(() => (window.testFiles.mayChange = false))
  }

  async allow(name: string): Promise<void> {
    await this.#page.evaluate((file) => window.testFiles.faults.delete(file), name)
  }

  /** Lets the app wait for a file until `release`, as for one that is only stored online. */
  async hold(name: string, when: OpenedFor): Promise<void> {
    await this.#page.evaluate(
      ([file, from]) => {
        let release = () => {}
        const released = new Promise<void>((resolve) => (release = resolve))
        window.testFiles.holds.set(file, { from, released, release })
      },
      [name, FIRST_OPEN[when]] as const,
    )
  }

  /** Like `hold`, but from now on, after the file has been opened a number of times more. */
  async holdAfter(name: string, opens: number): Promise<void> {
    await this.#page.evaluate(
      ([file, more]) => {
        let release = () => {}
        const released = new Promise<void>((resolve) => (release = resolve))
        const from = (window.testFiles.opens.get(file) ?? 0) + more + 1
        window.testFiles.holds.set(file, { from, released, release })
      },
      [name, opens] as const,
    )
  }

  /** Waits until the app is waiting for a file that is held. */
  async untilHeld(name: string): Promise<void> {
    await this.#page.waitForFunction((file) => {
      const { holds, opens } = window.testFiles
      return (opens.get(file) ?? 0) >= (holds.get(file)?.from ?? Infinity)
    }, name)
  }

  async release(name: string): Promise<void> {
    await this.#page.evaluate((file) => {
      window.testFiles.holds.get(file)?.release()
      window.testFiles.holds.delete(file)
    }, name)
  }

  /**
   * Lets the app open a file, but its content never arrives. The app's worker reports every two
   * seconds that it is still waiting. Here it does so 100 times as often, so that nobody has to
   * wait for minutes. The app counts these reports, and that part is not changed.
   */
  async withholdContent(name: string): Promise<void> {
    await this.#page.evaluate((file) => window.testFiles.silent.add(file), name)
  }

  async deliverContent(name: string): Promise<void> {
    await this.#page.evaluate((file) => window.testFiles.silent.delete(file), name)
  }

  /** Names of the files that were opened for more than their size and date, sorted. */
  async listOpenedToRead(): Promise<readonly string[]> {
    const opens = await this.#page.evaluate(() => [...window.testFiles.opens])
    return opens.flatMap(([name, count]) => (count > 1 ? [name] : [])).toSorted()
  }

  /** Adds files, or replaces them. The page has to be open. */
  async write(content: FolderContent): Promise<void> {
    const files = Object.entries(content).map(([path, value]): Prepared => [
      path,
      typeof value === 'string' || Buffer.isBuffer(value)
        ? { base64: Buffer.from(value).toString('base64') }
        : { picture: value },
    ])
    await this.#page.evaluate(writeFiles, [this.name, files] as const)
  }

  async remove(path: string): Promise<void> {
    await this.#page.evaluate(
      async ([name, parts]) => {
        let folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(name)
        for (const part of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(part)
        await folder.removeEntry(parts.at(-1) ?? '')
      },
      [this.name, path.split('/')] as const,
    )
  }

  /** Paths of all files that are really there, sorted. */
  async list(): Promise<readonly string[]> {
    const paths = await this.#page.evaluate(async (name) => {
      const found: string[] = []
      const visit = async (folder: FileSystemDirectoryHandle, prefix: string) => {
        for await (const [entry, handle] of folder.entries()) {
          if (handle.kind === 'file') found.push(prefix + entry)
          else await visit(handle as FileSystemDirectoryHandle, `${prefix}${entry}/`)
        }
      }
      const storage = await navigator.storage.getDirectory()
      await visit(await storage.getDirectoryHandle(name, { create: true }), '')
      return found
    }, this.name)
    return paths.toSorted()
  }
}

/** Runs in the page before the app. Real files stay as they are: only opening them is controlled. */
function controlFiles(): void {
  // The empty page of a new tab has no files.
  if (!('FileSystemFileHandle' in window)) return
  const control: FileControl = {
    opens: new Map(),
    faults: new Map(),
    holds: new Map(),
    silent: new Set(),
    broken: new Map(),
    mayChange: true,
  }
  window.testFiles = control
  const { getFile } = FileSystemFileHandle.prototype
  FileSystemFileHandle.prototype.getFile = async function (this: FileSystemFileHandle) {
    const count = (control.opens.get(this.name) ?? 0) + 1
    control.opens.set(this.name, count)
    const hold = control.holds.get(this.name)
    if (hold && count >= hold.from) await hold.released
    const fault = control.faults.get(this.name)
    if (fault && count >= fault.from) throw new DOMException('Refused by the test', fault.error)
    return getFile.call(this)
  }

  // While a file is deleted it has a temporary name, which ends with its own.
  const findBroken = (name: string) =>
    [...control.broken].find(([file]) => name.endsWith(file))?.[1]
  const { move, remove } = FileSystemFileHandle.prototype
  FileSystemFileHandle.prototype.move = async function (this: FileSystemFileHandle, name: string) {
    if (findBroken(this.name) === 'rename')
      throw new DOMException('In use', 'NoModificationAllowedError')
    return move?.call(this, name)
  }
  FileSystemFileHandle.prototype.remove = async function (this: FileSystemFileHandle) {
    const broken = findBroken(this.name)
    if (broken === 'remove') throw new DOMException('In use', 'NoModificationAllowedError')
    if (broken !== 'remove-unnoticed') return remove?.call(this)
  }

  const { queryPermission, requestPermission } = FileSystemHandle.prototype
  const isRefused = (options?: { mode?: string }) =>
    options?.mode === 'readwrite' && !control.mayChange
  FileSystemHandle.prototype.queryPermission = async function (this: FileSystemHandle, options) {
    return isRefused(options) ? 'denied' : queryPermission.call(this, options)
  }
  FileSystemHandle.prototype.requestPermission = async function (this: FileSystemHandle, options) {
    return isRefused(options) ? 'denied' : requestPermission.call(this, options)
  }

  window.Worker = class extends Worker {
    constructor(url: string | URL, options?: WorkerOptions) {
      if (control.silent.size === 0) {
        super(url, options)
        return
      }
      // Runs the app's own worker, after a few lines that prepare its surroundings.
      const names = JSON.stringify([...control.silent])
      const prepare = `
        const { slice } = Blob.prototype
        const { setInterval } = self
        self.setInterval = (task, ms) => setInterval(task, ms / 100)
        Blob.prototype.slice = function (...range) {
          const part = slice.apply(this, range)
          if (${names}.includes(this.name)) part.arrayBuffer = () => new Promise(() => {})
          return part
        }`
      const toUrl = (code: string) =>
        URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
      const app = new URL(url, location.href).href
      super(toUrl(`import '${toUrl(prepare)}'; import '${app}'`), { type: 'module' })
    }
  }
}

/** Runs in the page, so it can use nothing from this file. */
async function writeFiles([name, files]: readonly [string, Prepared[]]): Promise<void> {
  const draw = async ({ seed, width, height, type }: Picture): Promise<Blob> => {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser cannot draw')
    let state = seed * 7919 + 1
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647
    const color = () => `hsl(${random() * 360} ${40 + random() * 60}% ${15 + random() * 70}%)`
    context.fillStyle = color()
    context.fillRect(0, 0, width, height)
    // Relative sizes, so that one seed looks the same at every size.
    for (let shape = 0; shape < 24; shape += 1) {
      context.fillStyle = color()
      context.beginPath()
      context.ellipse(
        ...([random() * width, random() * height] as const),
        ...([(0.05 + random() * 0.2) * width, (0.05 + random() * 0.2) * height] as const),
        ...([random() * Math.PI, 0, 2 * Math.PI] as const),
      )
      context.fill()
    }
    return canvas.convertToBlob({ type, quality: 0.9 })
  }

  const storage = await navigator.storage.getDirectory()
  const root = await storage.getDirectoryHandle(name, { create: true })
  for (const [path, content] of files) {
    const parts = path.split('/')
    let folder = root
    for (const part of parts.slice(0, -1)) {
      folder = await folder.getDirectoryHandle(part, { create: true })
    }
    const file = await folder.getFileHandle(parts.at(-1) ?? '', { create: true })
    const stream = await file.createWritable()
    await stream.write(
      'picture' in content
        ? await draw(content.picture)
        : Uint8Array.from(atob(content.base64), (character) => character.charCodeAt(0)),
    )
    await stream.close()
  }
}
