import type { FolderContent } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const REPORT = 'The same report, word for word.'
const PLAN = 'A plan that exists twice in this folder'
const CONTRACT = 'This contract ends on 31 March 2027 for both sides.'

/** Two files with a clear best copy, one without, and a lot that only looks like a duplicate. */
const FOLDER: FolderContent = {
  'Work/report.txt': REPORT,
  'Backup/report copy.txt': REPORT,
  'Downloads/report (1).txt': REPORT,
  'Photos/sea.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  'Backup/sea copy.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  // No name or folder says which one is better.
  'north.txt': PLAN,
  'south.txt': PLAN,
  // Looks like the picture, but is another file.
  'Photos/sea small.webp': { seed: 1, width: 400, height: 300, type: 'image/webp' },
  // The same length, and only one digit is different.
  'Work/contract.txt': CONTRACT,
  'Backup/contract copy.txt': CONTRACT.replace('2027', '2028'),
  // The same length as the report, and really a copy of it. But nobody can read it.
  'Backup/locked report copy.txt': REPORT,
}
const NEVER_LISTED = ['sea small.webp', 'contract', 'locked report']

test.beforeEach(async ({ app, folder }) => {
  await app.openAsGuest()
  await folder.write(FOLDER)
  await folder.refuse('locked report copy.txt', 'reading')
  await app.checkFolder('4 duplicate and 1 similar files found')
  await app.goTo('Review Files')
})

test('lists each file with its copies, places and previews', async ({ app, page }) => {
  await expect(page.getByRole('heading', { name: '4 extra copies of 3 files' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: /^Remove the extra copies/ })).toHaveCount(3)

  const report = app.reviewCard('report.txt')
  await expect(report).toContainText('My Computer, 3 copies')
  await expect(report).toContainText('Would keep Work/report.txt')
  await app.expand(report)
  const copies = report.getByRole('list', { name: 'Copies of this file' }).locator('> li')
  await expect(copies).toHaveCount(3)
  await expect(copies.nth(0)).toContainText('report.txtBest copy')
  await expect(copies.nth(0)).toContainText('On this computer, in Work')
  await expect(copies.filter({ hasText: 'report copy.txt' })).toContainText('in Backup')
  await expect(copies.filter({ hasText: 'report (1).txt' })).toContainText('in Downloads')
  await expect(report.getByText('Best copy', { exact: true })).toHaveCount(1)

  await report.getByRole('button', { name: 'Preview Backup/report copy.txt' }).click()
  const preview = page.getByRole('dialog')
  await expect(preview).toContainText('Backup/report copy.txt, 31 bytes.')
  await expect(preview.getByText(REPORT)).toBeVisible()
  await preview.getByRole('button', { name: 'Close preview' }).click()

  const picture = app.reviewCard('sea.jpg')
  await app.expand(picture)
  await picture.getByRole('button', { name: 'Preview Photos/sea.jpg' }).click()
  const image = preview.getByRole('img', { name: 'sea.jpg' })
  await expect(image).toBeVisible()
  const width = () => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)
  await expect.poll(width).toBe(1200)
})

test('selects one file and takes it back', async ({ app, page }) => {
  await app.reviewTick('report.txt').check()
  await expect(page.getByText('2 files selected, 62 bytes')).toBeVisible()
  await expect(app.reviewCard('report.txt')).toContainText(
    'Removes 2 copies, keeps Work/report.txt',
  )
  await expect(app.reviewTick('sea.jpg')).not.toBeChecked()

  await app.reviewTick('report.txt').uncheck()
  await expect(app.reviewCard('report.txt')).toContainText('You keep all copies')
  await expect(page.getByRole('link', { name: 'Continue' })).toHaveCount(0)

  // One copy alone, and back again.
  await app.expand(app.reviewCard('sea.jpg'))
  await app.copyChoice('Backup/sea copy.jpg', 'Remove').click()
  await expect(page.getByText('1 file selected')).toBeVisible()
  await expect(app.copyChoice('Photos/sea.jpg', 'Keep')).toHaveAttribute('aria-pressed', 'true')
  await app.copyChoice('Backup/sea copy.jpg', 'Keep').click()
  await expect(page.getByText('1 file selected')).toHaveCount(0)
})

test('selects all clear copies at once, and nothing that is only alike', async ({
  app,
  folder,
  page,
}) => {
  await page.getByRole('button', { name: 'Select All Extra Copies' }).click()
  await expect(page.getByText('3 files selected. Nothing has been deleted.')).toBeVisible()
  // Without a clear best copy, only the user can decide.
  await expect(
    page.getByText("For 1 file, CipherSpan isn't sure which copy is best."),
  ).toBeVisible()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2)

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Select All Extra Copies' }).click()

  for (const name of NEVER_LISTED) await expect(page.getByText(name)).toHaveCount(0)
  await app.continueToRemoval()
  const lines = app.lines('Files to remove')
  await expect(lines).toHaveCount(3)
  for (const [file, kept] of [
    ['Test Folder/Backup/report copy.txt', 'Test Folder/Work/report.txt'],
    ['Test Folder/Downloads/report (1).txt', 'Test Folder/Work/report.txt'],
    ['Test Folder/Backup/sea copy.jpg', 'Test Folder/Photos/sea.jpg'],
  ] as const) {
    await expect(lines.filter({ hasText: file })).toContainText(`You keep ${kept}`)
  }
  for (const name of NEVER_LISTED) await expect(page.getByText(name)).toHaveCount(0)

  await page.getByRole('button', { name: "Don't remove sea copy.jpg" }).click()
  await expect(lines).toHaveCount(2)
  // Nothing of all this has changed a file.
  expect(await folder.list()).toEqual(Object.keys(FOLDER).toSorted())
})

test.describe('the copy to keep', () => {
  test('is the best copy, and the last copy can never go', async ({ app }) => {
    await app.expand(app.reviewCard('report.txt'))
    await app.reviewTick('report.txt').check()
    await expect(app.copyChoice('Work/report.txt', 'Keep')).toHaveAttribute('aria-pressed', 'true')
    await expect(app.copyChoice('Work/report.txt', 'Remove')).toBeDisabled()
    for (const path of ['Backup/report copy.txt', 'Downloads/report (1).txt']) {
      await expect(app.copyChoice(path, 'Remove')).toHaveAttribute('aria-pressed', 'true')
    }
  })

  test('changes only if the user says so, and is protected from then on', async ({ app }) => {
    await app.reviewTick('report.txt').check()
    await app.expand(app.reviewCard('report.txt'))
    await app.copyChoice('Backup/report copy.txt', 'Keep').click()
    await app.copyChoice('Work/report.txt', 'Remove').click()
    await expect(app.copyChoice('Backup/report copy.txt', 'Remove')).toBeDisabled()

    await app.continueToRemoval()
    const lines = app.lines('Files to remove')
    await expect(lines).toHaveCount(2)
    await expect(lines.filter({ hasText: 'Work/report.txt' })).toHaveCount(1)
    await expect(
      lines.filter({ hasText: 'You keep Test Folder/Backup/report copy.txt' }),
    ).toHaveCount(2)
  })

  test('is chosen by the user if there is no clear best copy', async ({ app }) => {
    const plan = app.page.getByRole('article').filter({ hasText: 'Choose which copy to keep' })
    await app.expand(plan)
    await expect(plan.getByText('Best copy', { exact: true })).toHaveCount(0)
    await app.copyChoice('south.txt', 'Keep').click()
    await expect(app.copyChoice('south.txt', 'Remove')).toBeDisabled()
    await app.continueToRemoval()
    await expect(app.lines('Files to remove')).toHaveCount(1)
    await expect(app.lines('Files to remove')).toContainText('You keep Test Folder/south.txt')
  })
})
