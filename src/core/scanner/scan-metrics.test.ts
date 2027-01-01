import { describe, expect, it } from 'vitest'

import { ScanMetricsRecorder } from '@/core/scanner/scan-metrics'

describe('ScanMetricsRecorder', () => {
  it('records privacy-safe scan stage metrics without file names or contents', () => {
    const recorder = new ScanMetricsRecorder()
    recorder.startScan(2)
    recorder.finishTraversal(5000)
    recorder.startHashing()
    recorder.recordPrefilter(400)
    recorder.finishHashing({
      filesProcessed: 5000,
      filesRead: 120,
      fullHashesGenerated: 118,
      interruptionReason: null,
    })

    const metrics = recorder.finishScan()
    expect(metrics.filesDiscovered).toBe(5000)
    expect(metrics.filesProcessed).toBe(5000)
    expect(metrics.filesRead).toBe(520)
    expect(metrics.fullHashesGenerated).toBe(118)
    expect(metrics.workerConcurrency).toBe(2)
    expect(metrics.interruptionReason).toBeNull()
    expect(metrics.traversalDurationMs).toBeGreaterThanOrEqual(0)
    expect(metrics.hashingDurationMs).toBeGreaterThanOrEqual(0)
    expect(metrics.totalDurationMs).toBeGreaterThanOrEqual(0)
    expect(JSON.stringify(metrics)).not.toContain('.jpg')
  })
})
