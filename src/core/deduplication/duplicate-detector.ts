import { detectDuplicates } from '@/core/deduplication/duplicate-grouper'
import type { DetectionState } from '@/core/deduplication/duplicate-types'
import { ObservableState } from '@/core/observable-state'
import type { DuplicateTotals, FileNode } from '@/types'

export type RecordTotals = (scanId: string, totals: DuplicateTotals) => void

/** Owns the detection lifecycle. Each run replaces the previous result. */
export class DuplicateDetector {
  readonly #onFinish: RecordTotals
  readonly #state = new ObservableState<DetectionState>({ status: 'idle' })

  constructor(onFinish: RecordTotals) {
    this.#onFinish = onFinish
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  readonly detect = async (scanId: string, files: readonly FileNode[]): Promise<void> => {
    if (this.#state.get().status === 'detecting') return
    this.#state.set({ status: 'detecting', scanId })

    // Comparing takes one short burst. This lets the browser show the status first.
    await new Promise((resolve) => setTimeout(resolve, 0))

    try {
      const result = detectDuplicates(scanId, files, new Date().toISOString())
      this.#onFinish(scanId, result.totals)
      this.#state.set({ status: 'completed', result })
    } catch {
      this.#state.set({ status: 'failed', scanId })
    }
  }
}
