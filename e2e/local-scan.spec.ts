import { expect, test } from './fixtures/test.ts'

const REPORT = 'The same report, word for word.'
/** As long as the report, but with other words. */
const LETTER = 'A letter with the same length!!'
const PLAN = 'A plan that exists three times'

test('shows each step of the check, and then the answer', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'Old/report copy.txt': REPORT })
  await folder.hold('report.txt', 'listing')
  await app.startFolderCheck()

  await expect(app.checking).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Check in progress' })).toBeVisible()
  await expect(app.currentStep).toHaveText('Finding your files')

  await folder.hold('report copy.txt', 'reading')
  await folder.release('report.txt')
  await expect(app.currentStep).toHaveText('Looking inside them')
  await expect(page.getByText(/^1 of 2 files checked|^0 of 2 files checked/)).toBeVisible()
  await expect(app.title('1 duplicate file found')).toBeHidden()

  await folder.release('report copy.txt')
  await expect(app.title('1 duplicate file found')).toBeVisible()
  await expect(app.checking).toBeHidden()
  await expect(page.getByText('Nothing has been removed.')).toBeVisible()
  await expect(app.detail('Files found')).toHaveText('2')
})

test('lists exact copies, and nothing that only has the same size', async ({
  app,
  folder,
  page,
}) => {
  expect(LETTER).toHaveLength(REPORT.length)
  const files = {
    'report.txt': REPORT,
    'Old/report copy.txt': REPORT,
    'letter.txt': LETTER,
    'plan.txt': PLAN,
    'Work/plan (1).txt': PLAN,
    'Work/2026/plan final.md': PLAN,
    'alone.txt': 'Nothing else is as long as this one line.',
  }
  await app.openAsGuest()
  await folder.write(files)
  await app.checkFolder('3 duplicate files found')

  await page.getByRole('link', { name: 'See Duplicates' }).click()
  await expect(page.getByText('3 duplicate files found')).toBeVisible()
  await expect(app.found).toHaveCount(2)
  await expect(app.foundAs('Exact copy')).toHaveCount(2)

  const plans = app.found.filter({ hasText: '3 copies, 30 bytes each' })
  await app.expand(plans)
  // The first row holds the names of the columns.
  await expect(plans.getByRole('row')).toHaveCount(4)
  for (const name of ['plan.txt', 'plan (1).txt', 'plan final.md']) {
    await expect(plans.getByRole('cell', { name, exact: true })).toBeVisible()
  }
  await expect(plans.getByRole('cell', { name: 'Work/2026' })).toBeVisible()

  const reports = app.found.filter({ hasText: '2 copies, 31 bytes each' })
  await app.expand(reports)
  await expect(reports.getByRole('row')).toHaveCount(3)
  await expect(reports.getByRole('cell', { name: 'report.txt', exact: true })).toBeVisible()
  await expect(reports.getByRole('cell', { name: 'report copy.txt' })).toBeVisible()

  await expect(page.getByText('letter.txt')).toHaveCount(0)
  await expect(page.getByText('alone.txt')).toHaveCount(0)
  // Looking changes nothing.
  expect(await folder.list()).toEqual(Object.keys(files).toSorted())
})

test('says so if nothing is the same', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'letter.txt': LETTER, 'plan.txt': PLAN })
  await app.checkFolder('No duplicate files found')
  await expect(page.getByRole('link', { name: 'See Duplicates' })).toHaveCount(0)
  await app.goTo('Duplicates')
  await expect(page.getByText('No duplicate files left')).toBeVisible()
})

test('names files that the computer refuses, and compares the others', async ({
  app,
  folder,
  page,
}) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'Old/report copy.txt': REPORT, 'locked.txt': REPORT })
  await folder.refuse('locked.txt', 'listing')
  await app.checkFolder('1 duplicate file found')

  await expect(app.detail('Files found')).toHaveText('2')
  await expect(page.getByText("1 item couldn't be included.")).toBeVisible()
  await app.openDetails("Files and folders that couldn't be included")
  const issue = page.getByRole('listitem').filter({ hasText: 'locked.txt' })
  await expect(issue).toContainText("Your computer didn't allow access")
})

test('names pictures that it cannot compare, but still finds exact copies of them', async ({
  app,
  folder,
  page,
}) => {
  const broken = 'This is text, whatever the name of the file says.'
  await app.openAsGuest()
  await folder.write({
    'broken.jpg': broken,
    'Old/broken copy.jpg': broken,
    'moving.gif': 'GIF89a, a kind that is not compared',
  })
  await app.checkFolder('1 duplicate file found')

  await app.goTo('Duplicates')
  await expect(app.foundAs('Exact copy')).toHaveCount(1)
  await expect(app.foundAs('Similar')).toHaveCount(0)
  await app.openDetails("3 files couldn't be fully checked")
  const issues = page.getByRole('listitem')
  await expect(issues.filter({ hasText: 'moving.gif' })).toContainText(
    "This kind of picture can't be compared yet",
  )
  for (const name of ['Old/broken copy.jpg', /^broken\.jpg/]) {
    await expect(issues.filter({ hasText: name })).toContainText(
      'Damaged, or not really a JPG, PNG or WebP picture',
    )
  }
})
