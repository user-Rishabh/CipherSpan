import { detectDriveDuplicates, type DriveDuplicateResult } from '@/core/drive/drive-duplicates'
import { ObservableState } from '@/core/observable-state'
import type { FileNode } from '@/types'

export type DriveDetectionState =
  | { status: 'idle' }
  | { status: 'detecting' }
  | { status: 'completed'; result: DriveDuplicateResult }
  | { status: 'failed'; source: readonly FileNode[] }

/** Owns the detection for Google Drive. It knows nothing about local files. */
export class DriveDuplicateDetector {
  readonly #onFinish: (result: DriveDuplicateResult) => void
  readonly #state = new ObservableState<DriveDetectionState>({ status: 'idle' })
  /** Identifies the latest run, so that a cleared one cannot bring its result back. */
  #run = 0

  constructor(onFinish: (result: DriveDuplicateResult) => void) {
    this.#onFinish = onFinish
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  readonly detect = async (scanId: string, files: readonly FileNode[]): Promise<void> => {
    if (this.#state.get().status === 'detecting') return
    const run = (this.#run += 1)
    this.#state.set({ status: 'detecting' })

    // Comparing takes one short burst. This lets the browser show the status first.
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (run !== this.#run) return

    try {
      const result = detectDriveDuplicates(scanId, files, new Date().toISOString())
      this.#onFinish(result)
      this.#state.set({ status: 'completed', result })
    } catch {
      this.#state.set({ status: 'failed', source: files })
    }
  }

  /** Forgets the result, for example when another scan starts or the account is disconnected. */
  readonly clear = (): void => {
    if (this.#state.get().status === 'idle') return
    this.#run += 1
    this.#state.set({ status: 'idle' })
  }
}
