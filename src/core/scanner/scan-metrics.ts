/**
 * Privacy-safe scan telemetry. Never records file names, paths, hashes, or file contents.
 */
export interface ScanPerformanceMetrics {
  filesDiscovered: number
  filesProcessed: number
  filesRead: number
  fullHashesGenerated: number
  traversalDurationMs: number
  hashingDurationMs: number
  totalDurationMs: number
  workerConcurrency: number
  interruptionReason: string | null
}

export class ScanMetricsRecorder {
  #startedAt = 0
  #traversalStart = 0
  #hashingStart = 0
  #metrics: ScanPerformanceMetrics = {
    filesDiscovered: 0,
    filesProcessed: 0,
    filesRead: 0,
    fullHashesGenerated: 0,
    traversalDurationMs: 0,
    hashingDurationMs: 0,
    totalDurationMs: 0,
    workerConcurrency: 0,
    interruptionReason: null,
  }

  startScan(workerConcurrency: number): void {
    const now = performance.now()
    this.#startedAt = now
    this.#traversalStart = now
    this.#hashingStart = 0
    this.#metrics = {
      filesDiscovered: 0,
      filesProcessed: 0,
      filesRead: 0,
      fullHashesGenerated: 0,
      traversalDurationMs: 0,
      hashingDurationMs: 0,
      totalDurationMs: 0,
      workerConcurrency,
      interruptionReason: null,
    }
  }

  finishTraversal(filesDiscovered: number): void {
    this.#metrics.filesDiscovered = filesDiscovered
    this.#metrics.traversalDurationMs = Math.max(0, performance.now() - this.#traversalStart)
  }

  startHashing(): void {
    this.#hashingStart = performance.now()
  }

  recordPrefilter(filesRead: number): void {
    this.#metrics.filesRead += filesRead
  }

  finishHashing({
    filesProcessed,
    filesRead,
    fullHashesGenerated,
    interruptionReason = null,
  }: {
    filesProcessed: number
    filesRead: number
    fullHashesGenerated: number
    interruptionReason?: string | null
  }): void {
    if (this.#hashingStart > 0) {
      this.#metrics.hashingDurationMs = Math.max(0, performance.now() - this.#hashingStart)
    }
    this.#metrics.filesProcessed = filesProcessed
    this.#metrics.filesRead += filesRead
    this.#metrics.fullHashesGenerated = fullHashesGenerated
    this.#metrics.interruptionReason = interruptionReason
    this.#metrics.totalDurationMs = Math.max(0, performance.now() - this.#startedAt)
  }

  finishScan(interruptionReason: string | null = null): ScanPerformanceMetrics {
    if (this.#metrics.totalDurationMs === 0 && this.#startedAt > 0) {
      this.#metrics.totalDurationMs = Math.max(0, performance.now() - this.#startedAt)
    }
    if (interruptionReason !== null) {
      this.#metrics.interruptionReason = interruptionReason
    }
    return { ...this.#metrics }
  }

  snapshot(): ScanPerformanceMetrics {
    return { ...this.#metrics }
  }
}
