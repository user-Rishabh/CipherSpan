import type { App } from './fixtures/app.ts'
import { expect, test } from './fixtures/test.ts'

const REPORT = 'The same report, word for word.'
/** As long as the report, so that both have to be read. */
const LETTER = 'A letter with the same length!!'
const FILM = 'A film that is only once in this folder.'

/** No page may sound as if every file had been compared. */
async function expectNoConclusion(app: App): Promise<void> {
  await expect(app.page.getByText(/No duplicate files (found|left)/)).toHaveCount(0)
  await expect(app.page.getByText('There are no copies in')).toHaveCount(0)
}

/** Home and Duplicates give the same answer as My Computer. */
async function expectIncompleteEverywhere(app: App, details: string): Promise<void> {
  const { page } = app
  await app.goTo('Duplicates')
  await expect(page.getByText('No duplicates among the files that could be compared')).toBeVisible()
  await expect(page.getByText(details)).toBeVisible()
  await expectNoConclusion(app)
  await app.goTo('Home')
  await expect(page.getByText('Not all files could be compared')).toBeVisible()
  await expect(page.getByText(details)).toBeVisible()
  await expectNoConclusion(app)
  // Files in doubt are never offered for removal.
  await app.goTo('Review Files')
  await expect(page.getByText('Nothing to review yet')).toBeVisible()
}

test('says that every file was compared, if that is so', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'letter.txt': LETTER, 'film.mp4': FILM })
  await app.checkFolder('No duplicate files found')
  await expect(page.getByText('There are no copies in Test Folder.')).toBeVisible()
  await expect(page.getByText('There may still be copies.')).toHaveCount(0)
  await app.goTo('Duplicates')
  await expect(page.getByText('No duplicate files left')).toBeVisible()
  await app.goTo('Home')
  await expect(page.getByText('No duplicate files found')).toBeVisible()
})

test('does not say "no duplicates" if a file could not be read', async ({ app, folder, page }) => {
  await app.openAsGuest()
  // The locked file is really a copy of the report.
  await folder.write({ 'report.txt': REPORT, 'locked.txt': REPORT, 'film.mp4': FILM })
  await folder.refuse('locked.txt', 'reading')
  await app.checkFolder("Some files couldn't be checked")
  await expect(page.getByText('2 files were compared, and no copies were found')).toBeVisible()
  await expect(page.getByText("1 file couldn't be checked, so it was left out.")).toBeVisible()
  await expect(page.getByText('There may still be copies.')).toBeVisible()
  await expectNoConclusion(app)
  await expectIncompleteEverywhere(
    app,
    "2 files on this computer were compared. 1 file couldn't be compared.",
  )

  await folder.allow('locked.txt')
  await app.goTo('My Computer')
  await page.getByRole('button', { name: 'Try those again' }).click()
  await expect(app.title('1 duplicate file found')).toBeVisible()
  await expect(page.getByText('There may still be copies.')).toHaveCount(0)
})

test('does not say "no duplicates" if a file could not even be listed', async ({
  app,
  folder,
  page,
}) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'locked.txt': REPORT })
  await folder.refuse('locked.txt', 'listing')
  await app.checkFolder("Some files couldn't be checked")
  await expect(page.getByText("1 file or folder couldn't be opened")).toBeVisible()
  await expect(page.getByText("there can't be an exact copy")).toHaveCount(0)
  await expectNoConclusion(app)
  await expectIncompleteEverywhere(
    app,
    "1 file on this computer was compared. 1 file or folder couldn't be compared.",
  )
})

test('calls the result partial after a stopped check', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'copy.txt': REPORT, 'film.mp4': FILM })
  await folder.hold('report.txt', 'reading')
  await folder.hold('copy.txt', 'reading')
  await app.startFolderCheck()
  await expect(app.currentStep).toHaveText('Looking inside them')
  await page.getByRole('button', { name: 'Stop' }).click()
  await page.getByRole('button', { name: 'Compare What Is Ready' }).click()
  await expect(app.title('No duplicates found so far')).toBeVisible()
  await expect(page.getByText('1 file was compared, and no copies were found')).toBeVisible()
  await expect(
    page.getByText("2 files weren't checked, because the check stopped early."),
  ).toBeVisible()
  await expectNoConclusion(app)
  await expectIncompleteEverywhere(app, "The check stopped early, so 2 files weren't compared.")

  await folder.release('report.txt')
  await folder.release('copy.txt')
  await app.goTo('My Computer')
  await page.getByRole('button', { name: 'Continue the check' }).click()
  await expect(app.title('1 duplicate file found')).toBeVisible()
})

test('says on every page that a scan was stopped', async ({ app, folder, page }) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'Later/copy.txt': REPORT })
  await folder.hold('copy.txt', 'listing')
  await app.startFolderCheck()
  await expect(page.getByText('1 file found')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(app.title('You stopped the scan')).toBeVisible()

  await app.goTo('Duplicates')
  await expect(page.getByText("Your files haven't been compared yet")).toBeVisible()
  await expect(page.getByText('The check stopped early')).toBeVisible()
  await expect(page.getByText('Nothing scanned yet')).toHaveCount(0)
  await expectNoConclusion(app)
  await app.goTo('Home')
  await expect(page.getByText('The scan stopped early')).toBeVisible()
  await expectNoConclusion(app)
})

test('mentions unread files next to duplicates, but never offers them for removal', async ({
  app,
  folder,
  page,
}) => {
  await app.openAsGuest()
  await folder.write({ 'report.txt': REPORT, 'report copy.txt': REPORT, 'locked.txt': REPORT })
  await folder.refuse('locked.txt', 'reading')
  await app.checkFolder('1 duplicate file found')
  await expect(page.getByText("1 file couldn't be checked, so it was left out.")).toBeVisible()

  await app.goTo('Duplicates')
  await expect(page.getByText("1 file couldn't be compared.")).toBeVisible()
  await expect(app.found).toHaveCount(1)
  await expect(app.found).toContainText('2 copies')

  await app.goTo('Review Files')
  await expect(page.getByRole('heading', { name: '1 extra copy of 1 file' })).toBeVisible()
  await app.reviewTick('report').check()
  await expect(page.getByText('locked.txt')).toHaveCount(0)
})
