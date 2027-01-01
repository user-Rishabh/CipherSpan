import { describe, expect, it } from 'vitest'

import { isInSection, NAV_ITEMS } from '@/components/layout/navigation'
import { ROUTES } from '@/lib/routes'

describe('navigation', () => {
  it('includes a dedicated Local & Drive sidebar item for cross-environment comparison', () => {
    const compareItem = NAV_ITEMS.find((item) => item.to === ROUTES.crossDuplicates)
    expect(compareItem).toBeDefined()
    expect(compareItem?.label).toBe('Local & Drive')
  })

  it('activates only Local & Drive on /duplicates/compare and only Duplicates on /duplicates', () => {
    const activeOnCompare = NAV_ITEMS.filter((item) => isInSection(item, ROUTES.crossDuplicates))
    expect(activeOnCompare.map((item) => item.to)).toEqual([ROUTES.crossDuplicates])

    const activeOnDuplicates = NAV_ITEMS.filter((item) => isInSection(item, ROUTES.duplicates))
    expect(activeOnDuplicates.map((item) => item.to)).toEqual([ROUTES.duplicates])
  })
})
