import { describe, expect, it } from 'vitest'

import { formatAutoSelectSummary } from '@/lib/review-list'

describe('formatAutoSelectSummary', () => {
  it('reports when nothing new can be selected', () => {
    expect(formatAutoSelectSummary([{ groups: 0, files: 0, conflicts: 0 }])).toBe(
      'There is nothing more to select at once.',
    )
  })

  it('formats singular and plural file and group counts', () => {
    expect(formatAutoSelectSummary([{ groups: 1, files: 1, conflicts: 0 }])).toBe(
      '1 duplicate file selected across 1 group. 1 recommended copy preserved. Nothing has been deleted.',
    )
    expect(
      formatAutoSelectSummary([
        { groups: 2, files: 5, conflicts: 0 },
        { groups: 3, files: 7, conflicts: 0 },
      ]),
    ).toBe(
      '12 duplicate files selected across 5 groups. 5 recommended copies preserved. Nothing has been deleted.',
    )
  })

  it('includes conflict notice when another review uses the same copies', () => {
    expect(formatAutoSelectSummary([{ groups: 1, files: 2, conflicts: 1 }])).toBe(
      '2 duplicate files selected across 1 group. 1 recommended copy preserved. Nothing has been deleted. 1 file left out, because another review already uses the same copies.',
    )
  })
})
