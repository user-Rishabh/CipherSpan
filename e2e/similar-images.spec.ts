import type { FolderContent } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

/** One picture in three kinds and sizes, an exact copy of the first, and an unrelated one. */
const PICTURES: FolderContent = {
  'sea.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  'Backup/sea copy.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  'sea.png': { seed: 1, width: 800, height: 600, type: 'image/png' },
  'sea.webp': { seed: 1, width: 400, height: 300, type: 'image/webp' },
  'town.jpg': { seed: 2, width: 1200, height: 900, type: 'image/jpeg' },
}

test('finds the same picture as JPG, PNG and WebP, apart from exact copies', async ({
  app,
  folder,
  page,
}) => {
  await app.openAsGuest()
  await folder.write(PICTURES)
  await app.checkFolder('1 duplicate and 2 similar files found')
  await page.getByRole('link', { name: 'See Duplicates' }).click()
  await expect(app.found).toHaveCount(2)

  const exact = app.foundAs('Exact copy')
  await expect(exact).toContainText('Everything inside is the same.')
  await app.expand(exact)
  await expect(exact.getByRole('row')).toHaveCount(3)
  await expect(exact.getByRole('cell', { name: 'sea.jpg', exact: true })).toBeVisible()
  await expect(exact.getByRole('cell', { name: 'sea copy.jpg' })).toBeVisible()

  const similar = app.foundAs('Similar')
  await expect(similar).toContainText('3 pictures')
  await app.expand(similar)
  await expect(similar.getByText('These are not the same file')).toBeVisible()
  await expect(similar.getByText(/^JPG, 1200 × 900/).first()).toBeVisible()
  await expect(similar.getByText('There is also 1 exact copy of it').first()).toBeVisible()
  await expect(similar.getByText(/^PNG, 800 × 600/)).toHaveCount(1)
  await expect(similar.getByText(/^WebP, 400 × 300/)).toHaveCount(1)
  await expect(similar.getByText('Different format: JPG and PNG')).toBeVisible()
  await expect(similar.getByText('Different format: JPG and WebP')).toBeVisible()
  // Never 100%, because that would sound like an exact copy.
  await expect(similar.getByText(/^\d+% alike$/)).toHaveText([/^[89]\d%/, /^[89]\d%/])

  await expect(page.getByText('town.jpg')).toHaveCount(0)
})

test('offers only the exact copy for removal', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write(PICTURES)
  await app.checkFolder('1 duplicate and 2 similar files found')
  await app.goTo('Review Files')
  await expect(page.getByRole('heading', { name: '1 extra copy of 1 file' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^Remove the extra copies of/ })).toHaveCount(1)
  for (const name of ['sea.png', 'sea.webp', 'town.jpg']) {
    await expect(page.getByText(name)).toHaveCount(0)
  }
})
