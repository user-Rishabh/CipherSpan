import { classifyFileError } from '@/core/file-errors'
import { hasChangedSinceScan } from '@/core/hashing/hash-utils'
import { HashSessionError } from '@/core/hashing/hash-types'
import { ObservableState } from '@/core/observable-state'
import { getLevel } from '@/core/similarity/image-matcher'
import {
  FINGERPRINT_VERSION,
  ImageError,
  type ImageFingerprint,
  type ImageProblem,
  type ImageSketch,
} from '@/core/similarity/image-types'
import { ImageWorkerPool } from '@/core/similarity/image-worker-pool'
import type { CreateImageWorker } from '@/core/similarity/image-worker-types'
import {
  getPairKey,
  type ImageItem,
  type ImageMatch,
  type PairDecision,
  type SimilarityState,
  type SimilarityStep,
  type SimilarityStore,
  type SimilarSet,
  type SkippedImage,
  type UnverifiedPair,
} from '@/core/similarity/similarity-types'
import type { FileNode } from '@/types'

const SUPPORTED = new Set(['jpg', 'jpeg', 'png', 'webp'])
/** Pictures as well, but the browser can't open them all, or they can hold several. */
const OTHER_IMAGES = new Set(
  'gif bmp tif tiff heic heif avif svg ico psd raw cr2 nef dng'.split(' '),
)

/** Contrast below which a picture is practically one colour. */
const MIN_CONTRAST = 4
const PUBLISH_INTERVAL_MS = 200
const SAVE_BATCH = 100
/** Closer looks need a small version of the pictures. About 28 KB each. */
const MAX_SKETCHES = 1_000
/** Pairs in doubt are listed for each picture only up to this number. */
const MAX_UNVERIFIED_PER_IMAGE = 3

const INITIAL_STATE: SimilarityState = {
  status: 'idle',
  runId: null,
  progress: { step: 'reading', done: 0, total: 0 },
  result: null,
  decisions: new Map(),
  isPersistent: true,
}

export interface SimilarImageFinderOptions {
  createWorker: CreateImageWorker
  openFile: (file: FileNode) => Promise<File>
  store: SimilarityStore
  concurrency: number
}

interface Run {
  pool: ImageWorkerPool
  step: SimilarityStep
  done: number
  total: number
  skipped: SkippedImage[]
  sketches: Map<string, ImageSketch>
}

/**
 * Finds pictures that look alike. It stands apart from the exact comparison and from everything
 * that can remove files: it only reads, and its results are never offered to a cleanup.
 */
export class SimilarImageFinder {
  readonly #options: SimilarImageFinderOptions
  readonly #state = new ObservableState<SimilarityState>(INITIAL_STATE)
  #run: Run | null = null
  /** Counts the owners, so that late answers for an earlier one are recognized. */
  #owners = 0

  constructor(options: SimilarImageFinderOptions) {
    this.#options = options
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  /** Reads the choices of the user who has just signed in. */
  readonly load = async (): Promise<void> => {
    const owner = this.#owners
    try {
      const decisions = await this.#options.store.loadDecisions()
      if (owner !== this.#owners) return
      // Choices already made on this page are the latest ones.
      this.#patch({ decisions: new Map([...decisions, ...this.#state.get().decisions]) })
    } catch {
      if (owner === this.#owners) this.#patch({ isPersistent: false })
    }
  }

  /** Forgets everything in memory, for example because the owner changes. */
  readonly forget = (): void => {
    this.#owners += 1
    this.#stop()
    this.#state.set(INITIAL_STATE)
  }

  /**
   * The same person goes on under another owner. Results, choices and a running check stay. Only
   * late answers of the earlier storage are ignored.
   */
  readonly handOver = (): void => {
    this.#owners += 1
    this.#patch({ isPersistent: true })
  }

  /** Drops a result that no longer fits the files. Choices stay. */
  readonly clear = (): void => {
    if (this.#state.get().status === 'idle') return
    this.#stop()
    this.#patch({ status: 'idle', result: null, progress: INITIAL_STATE.progress })
  }

  /** Ends the worker threads at once. */
  readonly cancel = (): void => {
    if (!this.#run) return
    this.#stop()
    this.#patch({ status: 'cancelled' })
  }

  readonly find = async (scanId: string, files: readonly FileNode[]): Promise<void> => {
    if (this.#run) return
    const { createWorker, concurrency } = this.#options
    const run: Run = {
      pool: new ImageWorkerPool(createWorker, concurrency),
      step: 'reading',
      done: 0,
      total: 0,
      skipped: [],
      sketches: new Map(),
    }
    this.#run = run
    this.#patch({ status: 'running', runId: crypto.randomUUID(), result: null })
    this.#publish(run)
    const timer = setInterval(() => this.#publish(run), PUBLISH_INTERVAL_MS)

    try {
      const items = await this.#readAll(run, files)
      if (this.#run !== run) return
      this.#begin(run, 'matching', items.length)
      // Most folders have no pictures at all, and then no worker has to be started.
      const candidates =
        items.length < 2
          ? new Uint32Array()
          : await run.pool.run(
              'match',
              items.map(({ fingerprint }) => fingerprint),
            )
      if (this.#run !== run) return
      const { sets, unverified } = await this.#compareAll(run, items, candidates)
      if (this.#run !== run) return
      this.#patch({
        status: 'completed',
        result: {
          scanId,
          source: files,
          finishedAt: new Date().toISOString(),
          imagesCompared: items.length,
          sets,
          unverified,
          skipped: run.skipped,
        },
      })
    } catch {
      if (this.#run === run) this.#patch({ status: 'failed' })
    } finally {
      clearInterval(timer)
      run.pool.close()
      if (this.#run === run) this.#run = null
    }
  }

  /** Remembers what the user says about two pictures. Null takes it back. */
  readonly decide = (first: ImageItem, second: ImageItem, decision: PairDecision | null): void => {
    const key = getPairKey(first, second)
    const decisions = new Map(this.#state.get().decisions)
    if (decision) decisions.set(key, decision)
    else decisions.delete(key)
    this.#patch({ decisions })
    this.#persist(this.#options.store.saveDecision(key, decision))
  }

  /** Deletes what is saved for this user: numbers about pictures, and all choices. */
  readonly deleteSaved = (): void => {
    this.#patch({ decisions: new Map() })
    this.#persist(this.#options.store.clear())
  }

  /** Reads the pictures that have no fingerprint yet. Exact copies are read once. */
  async #readAll(run: Run, files: readonly FileNode[]): Promise<readonly ImageItem[]> {
    const copies = new Map<string, [FileNode, ...FileNode[]]>()
    for (const file of files) {
      const extension = file.extension ?? ''
      if (OTHER_IMAGES.has(extension)) run.skipped.push({ file, problem: 'unsupported-format' })
      if (!SUPPORTED.has(extension)) continue
      const sha256 = file.hashStatus === 'hashed' ? file.hashes?.sha256 : undefined
      if (!sha256) {
        run.skipped.push({ file, problem: 'unreadable' })
        continue
      }
      const known = copies.get(sha256)
      if (known) known.push(file)
      else copies.set(sha256, [file])
    }

    this.#begin(run, 'reading', copies.size)
    const saved = await this.#loadSaved([...copies.keys()])
    if (this.#run !== run) return []
    const items: ImageItem[] = []
    let unsaved: [string, ImageFingerprint][] = []
    const save = () => {
      if (unsaved.length > 0) this.#persist(this.#options.store.saveFingerprints(unsaved))
      unsaved = []
    }

    await forEachInLanes([...copies], this.#options.concurrency * 2, async ([sha256, group]) => {
      if (this.#run !== run) return
      try {
        let fingerprint = saved.get(sha256)
        if (!fingerprint) {
          fingerprint = await this.#read(run, sha256, group[0])
          if (this.#run !== run) return
          unsaved.push([sha256, fingerprint])
          if (unsaved.length >= SAVE_BATCH) save()
        }
        if (fingerprint.contrast < MIN_CONTRAST) throw new ImageError('too-plain')
        items.push({ sha256, files: group, fingerprint })
      } catch (error) {
        for (const file of group) run.skipped.push({ file, problem: getProblem(error) })
      }
      run.done += 1
    })
    save()
    return items
  }

  async #loadSaved(ids: readonly string[]): Promise<ReadonlyMap<string, ImageFingerprint>> {
    try {
      const saved = await this.#options.store.loadFingerprints(ids)
      return new Map([...saved].filter(([, { version }]) => version === FINGERPRINT_VERSION))
    } catch {
      // Then every picture is simply read again.
      return new Map()
    }
  }

  async #read(run: Run, sha256: string, file: FileNode): Promise<ImageFingerprint> {
    const { fingerprint, sketch } = await run.pool.run('read', await this.#open(file))
    // An edited file no longer has the content that the fingerprint is saved for.
    await this.#open(file)
    remember(run.sketches, sha256, sketch)
    return fingerprint
  }

  async #open(file: FileNode): Promise<File> {
    const current = await this.#options.openFile(file)
    if (hasChangedSinceScan(file, current)) throw new ImageError('changed')
    return current
  }

  async #getSketch(run: Run, { sha256, files }: ImageItem): Promise<ImageSketch> {
    const known = run.sketches.get(sha256)
    if (known) return known
    const { sketch } = await run.pool.run('read', await this.#open(files[0]))
    remember(run.sketches, sha256, sketch)
    return sketch
  }

  /**
   * Looks closely at the candidates. The largest picture of a set comes first and is compared
   * with all others, and pictures that have found their set are not compared again.
   */
  async #compareAll(run: Run, items: readonly ImageItem[], candidates: Uint32Array) {
    const partners = new Map<ImageItem, ImageItem[]>()
    const { decisions } = this.#state.get()
    for (let index = 0; index < candidates.length; index += 2) {
      const first = items[candidates[index] ?? 0]
      const second = items[candidates[index + 1] ?? 0]
      if (!first || !second || decisions.get(getPairKey(first, second)) === 'not-similar') continue
      connect(partners, first, second)
      connect(partners, second, first)
    }

    this.#begin(run, 'comparing', partners.size)
    const sets: SimilarSet[] = []
    const unverified: UnverifiedPair[] = []
    const settled = new Set<ImageItem>()
    const looked = new Set<string>()
    for (const main of [...partners.keys()].sort(byQuality)) {
      run.done += 1
      if (settled.has(main)) continue
      const others = (partners.get(main) ?? []).filter(
        (other) => !settled.has(other) && !looked.has(getPairKey(main, other)),
      )
      const compared: (ImageMatch | null)[] = []
      await forEachInLanes(others, this.#options.concurrency * 2, async (other) => {
        if (this.#run === run) compared.push(await this.#compare(run, main, other))
      })
      if (this.#run !== run) return { sets, unverified }
      const matches: ImageMatch[] = []
      const doubtful: UnverifiedPair[] = []
      for (const match of compared) {
        if (!match) continue
        looked.add(getPairKey(main, match.item))
        const level = getLevel(match.comparison)
        if (level === 'similar') matches.push(match)
        if (level === 'unverified') doubtful.push({ main, ...match })
      }
      if (matches.length > 0) {
        settled.add(main)
        for (const { item } of matches) settled.add(item)
        sets.push({ main, matches: matches.sort((a, b) => byQuality(a.item, b.item)) })
      }
      unverified.push(
        ...doubtful
          .sort((a, b) => b.comparison.likeness - a.comparison.likeness)
          .slice(0, MAX_UNVERIFIED_PER_IMAGE),
      )
    }
    return { sets, unverified }
  }

  /** Null if one of the files can't be opened any more. */
  async #compare(run: Run, main: ImageItem, item: ImageItem): Promise<ImageMatch | null> {
    try {
      const pair = await Promise.all([this.#getSketch(run, main), this.#getSketch(run, item)])
      return { item, comparison: await run.pool.run('compare', pair) }
    } catch (error) {
      if (this.#run !== run || error instanceof ImageError) return null
      if (error instanceof HashSessionError || error instanceof DOMException) return null
      throw error
    }
  }

  #begin(run: Run, step: SimilarityStep, total: number): void {
    Object.assign(run, { step, total, done: 0 })
    this.#publish(run)
  }

  #publish(run: Run): void {
    if (this.#run !== run) return
    this.#patch({ progress: { step: run.step, done: run.done, total: run.total } })
  }

  #stop(): void {
    const run = this.#run
    this.#run = null
    run?.pool.close()
  }

  #patch(changes: Partial<SimilarityState>): void {
    this.#state.set({ ...this.#state.get(), ...changes })
  }

  #persist(write: Promise<void>): void {
    const owner = this.#owners
    write.catch(() => {
      if (owner === this.#owners) this.#patch({ isPersistent: false })
    })
  }
}

function connect(partners: Map<ImageItem, ImageItem[]>, from: ImageItem, to: ImageItem): void {
  const known = partners.get(from)
  if (known) known.push(to)
  else partners.set(from, [to])
}

/** Works on a few entries at a time, so that not all files are opened at once. */
async function forEachInLanes<T>(
  list: readonly T[],
  lanes: number,
  work: (entry: T) => Promise<void>,
): Promise<void> {
  const rest = list.values()
  await Promise.all(
    Array.from({ length: Math.min(lanes, list.length) }, async () => {
      for (const entry of rest) await work(entry)
    }),
  )
}

/** The one with the most pixels is probably closest to the original. Then the largest file. */
function byQuality(a: ImageItem, b: ImageItem): number {
  const pixels = ({ fingerprint: { width, height } }: ImageItem) => width * height
  const bytes = ({ files }: ImageItem) => files[0].sizeBytes ?? 0
  return pixels(b) - pixels(a) || bytes(b) - bytes(a) || (a.sha256 < b.sha256 ? -1 : 1)
}

/** Drops the oldest one when there are too many. It can be made again. */
function remember(sketches: Map<string, ImageSketch>, sha256: string, sketch: ImageSketch): void {
  sketches.set(sha256, sketch)
  if (sketches.size <= MAX_SKETCHES) return
  const [oldest] = sketches.keys()
  if (oldest !== undefined) sketches.delete(oldest)
}

function getProblem(error: unknown): ImageProblem {
  if (error instanceof ImageError) return error.problem
  if (error instanceof HashSessionError) return 'permission-denied'
  if (error instanceof DOMException) return classifyFileError(error)
  throw error
}
