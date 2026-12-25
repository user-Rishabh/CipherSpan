import {
  matchAcrossEnvironments,
  type CrossMatchInput,
  type CrossMatchResult,
} from '@/core/cross-environment/cross-matcher'
import { ObservableState } from '@/core/observable-state'

export type CrossMatchState =
  | { status: 'idle' }
  | { status: 'matching' }
  | { status: 'completed'; result: CrossMatchResult }
  | { status: 'failed' }

/**
 * Owns the comparison between this computer and Google Drive. It gets two finished lists and
 * has no access to files, folders or Google. The detections of the two sides do not know it.
 */
export class CrossMatchManager {
  readonly #onFinish: (result: CrossMatchResult) => void
  readonly #state = new ObservableState<CrossMatchState>({ status: 'idle' })
  /** Identifies the latest run, so that a cleared one cannot bring its result back. */
  #run = 0

  constructor(onFinish: (result: CrossMatchResult) => void) {
    this.#onFinish = onFinish
  }

  readonly getState = this.#state.get
  readonly subscribe = this.#state.subscribe

  readonly match = async (input: CrossMatchInput): Promise<void> => {
    if (this.#state.get().status === 'matching') return
    const run = (this.#run += 1)
    this.#state.set({ status: 'matching' })

    // Comparing takes one short burst. This lets the browser show the status first.
    await new Promise((resolve) => setTimeout(resolve, 0))
    if (run !== this.#run) return

    try {
      const result = matchAcrossEnvironments(input, new Date().toISOString())
      this.#onFinish(result)
      this.#state.set({ status: 'completed', result })
    } catch {
      this.#state.set({ status: 'failed' })
    }
  }

  /** Forgets the result, because one of the two lists is no longer the one it describes. */
  readonly clear = (): void => {
    if (this.#state.get().status === 'idle') return
    this.#run += 1
    this.#state.set({ status: 'idle' })
  }
}
