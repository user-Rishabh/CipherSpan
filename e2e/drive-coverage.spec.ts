import type { App } from './fixtures/app.ts'
import { driveFile } from './fixtures/fake-google.ts'
import { expect, test } from './fixtures/test.ts'

const CONTENT = 'The same content, described in two ways'
const NO_MD5 = { md5Checksum: undefined }
const NO_SHA = { sha256Checksum: undefined }

/** No page may sound as if every file had been compared. */
async function expectNoConclusion(app: App): Promise<void> {
  await expect(app.page.getByText(/No duplicate files (found|left)/)).toHaveCount(0)
}

test('does not say "no duplicates" about files that could not be compared', async ({
  app,
  google,
  page,
}) => {
  google.setDrive([
    driveFile('p1', 'only md5.bin', CONTENT, NO_SHA),
    driveFile('p2', 'only sha.bin', CONTENT, NO_MD5),
  ])
  await app.signIn()
  await app.checkDrive("Some files couldn't be compared")
  await expect(page.getByText("2 files couldn't be compared")).toBeVisible()
  await expect(page.getByText('They may or may not have copies.')).toBeVisible()
  await expect(app.detail('Files that can be compared')).toHaveText('0')
  await expectNoConclusion(app)
  await app.openDetails('See all 2 files')
  for (const name of ['only md5.bin', 'only sha.bin']) {
    await expect(app.fileRow(name)).toContainText('No, too few details')
  }

  await page.getByRole('link', { name: 'See Which Files' }).click()
  await expect(page).toHaveURL('/duplicates')
  await expect(page.getByText('No duplicates among the files that could be compared')).toBeVisible()
  await expectNoConclusion(app)
  await expect(app.found).toHaveCount(0)
  await app.openDetails("2 files couldn't be fully checked")
  for (const name of ['only md5.bin', 'only sha.bin']) {
    await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText(
      'Not enough details to compare',
    )
  }

  await app.goTo('Home')
  await expect(page.getByText('Not all files could be compared')).toBeVisible()
  await expectNoConclusion(app)

  // Files in doubt are never offered for removal.
  await app.goTo('Review Files')
  await expect(page.getByText('Nothing to review yet')).toBeVisible()
})

test('tells compared files from the others, with and without duplicates', async ({
  app,
  google,
  page,
}) => {
  const doubtful = [
    driveFile('p1', 'only md5.bin', CONTENT, NO_SHA),
    driveFile('p2', 'only sha.bin', CONTENT, NO_MD5),
  ]
  const invoice = driveFile('i1', 'invoice.pdf', 'An invoice')
  google.setDrive([...doubtful, invoice])
  await app.signIn()
  await app.checkDrive("Some files couldn't be compared")
  await expect(page.getByText('1 file was compared, and no copies were found.')).toBeVisible()
  await expect(page.getByText("2 files couldn't be compared")).toBeVisible()
  await expect(app.detail('Files that can be compared')).toHaveText('1')

  google.setDrive([...doubtful, invoice, driveFile('i2', 'invoice (1).pdf', 'An invoice')])
  await page.getByRole('button', { name: 'Scan Again' }).click()
  await expect(app.title('1 duplicate file found')).toBeVisible()
  await expect(page.getByText("2 files couldn't be compared")).toBeVisible()

  await app.goTo('Review Files')
  await expect(page.getByRole('heading', { name: '1 extra copy of 1 file' })).toBeVisible()
  await expect(page.getByText(/only (md5|sha)\.bin/)).toHaveCount(0)
})

test('still says "no duplicates" if everything that has content was compared', async ({
  app,
  google,
  page,
}) => {
  google.setDrive([
    driveFile('i1', 'invoice.pdf', 'An invoice'),
    driveFile('n1', 'notes.txt', 'Some notes'),
    driveFile('g1', 'Plan', '', {
      ...NO_MD5,
      ...NO_SHA,
      size: undefined,
      mimeType: 'application/vnd.google-apps.document',
    }),
  ])
  await app.signIn()
  await app.checkDrive('No duplicate files found')
  await expect(page.getByText("1 file couldn't be compared. This is normal")).toBeVisible()
  await app.goTo('Duplicates')
  await expect(page.getByText('No duplicate files left')).toBeVisible()
  await app.goTo('Home')
  await expect(page.getByText('No duplicate files found')).toBeVisible()
})

test.describe('a Drive scan that did not finish', () => {
  const REPORT = 'The same report, word for word.'
  const LOCAL = { 'plan.txt': 'A plan', 'letter.txt': 'A longer letter' }
  /** The copies are far apart, so that a stopped scan has seen only one of them. */
  const DRIVE = [
    driveFile('i1', 'invoice.pdf', 'An invoice'),
    driveFile('n1', 'notes.txt', 'Some notes'),
    driveFile('i2', 'invoice (1).pdf', 'An invoice'),
  ]
  const UNVERIFIED = "Your files in Google Drive haven't been compared"

  test('is not taken for a Drive without duplicates after a stop', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive(DRIVE)
    google.pageSize = 1
    google.answeredPages = 2
    await app.signIn()
    await folder.write(LOCAL)
    await app.checkFolder('No duplicate files found')
    await app.stopDriveScan('2 files found')
    await expect(
      page.getByText("They haven't been compared, so there may be copies."),
    ).toBeVisible()
    await expectNoConclusion(app)

    await app.goTo('Duplicates')
    await expect(
      page.getByText('No duplicates among the files that could be compared'),
    ).toBeVisible()
    await expect(page.getByText(UNVERIFIED)).toBeVisible()
    await expect(page.getByText('2 files found by then are still unverified.')).toBeVisible()
    await expectNoConclusion(app)

    await app.goTo('Home')
    await expect(page.getByText('The scan stopped early')).toBeVisible()
    await expect(page.getByText('Scan stopped early after 2 files')).toBeVisible()
    await expectNoConclusion(app)
    await app.goTo('Review Files')
    await expect(page.getByText('Nothing to review yet')).toBeVisible()

    // The answer for the folder is still valid.
    await app.goTo('My Computer')
    await expect(app.title('No duplicate files found')).toBeVisible()

    google.answeredPages = Infinity
    await app.goTo('Duplicates')
    await page.getByRole('main').getByRole('link', { name: 'Open Google Drive' }).click()
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(app.title('1 duplicate file found')).toBeVisible()
    await app.goTo('Duplicates')
    await expect(app.foundAs('Exact copy')).toHaveCount(1)
    await expect(page.getByText(UNVERIFIED)).toHaveCount(0)
  })

  test('is not taken for an empty Drive if nothing had been found yet', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive(DRIVE)
    google.answeredPages = 0
    await app.signIn()
    await folder.write(LOCAL)
    await app.checkFolder('No duplicate files found')
    await app.stopDriveScan('0 files found')
    await app.goTo('Duplicates')
    await expect(page.getByText(UNVERIFIED)).toBeVisible()
    await expectNoConclusion(app)
    await app.goTo('Home')
    await expect(page.getByText('The scan stopped early')).toBeVisible()
    await expectNoConclusion(app)
  })

  test('says that Drive is unverified if it was the only scan', async ({ app, google, page }) => {
    google.setDrive(DRIVE)
    google.answeredPages = 0
    await app.signIn()
    await app.stopDriveScan('0 files found')
    await app.goTo('Duplicates')
    await expect(page.getByText("Your files haven't been compared yet")).toBeVisible()
    await expect(page.getByText(UNVERIFIED)).toBeVisible()
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Open Google Drive' }),
    ).toBeVisible()
  })

  test('keeps the results and choices for the folder if Google fails half-way', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive(DRIVE)
    google.pageSize = 1
    let pages = 0
    google.fail = ({ path }) =>
      path === 'files' && (pages += 1) > 2 ? { status: 401, reason: 'authError' } : null
    await app.signIn()
    await folder.write({ 'report.txt': REPORT, 'report copy.txt': REPORT })
    await app.checkFolder('1 duplicate file found')
    await app.goTo('Review Files')
    await app.reviewTick('report').check()
    await app.checkDrive('The scan stopped early')

    await app.goTo('Duplicates')
    await expect(app.foundAs('Exact copy')).toHaveCount(1)
    await expect(page.getByText('1 duplicate file found')).toBeVisible()
    await expect(page.getByText(UNVERIFIED)).toBeVisible()
    await app.goTo('Review Files')
    await expect(app.reviewTick('report')).toBeChecked()
    await expect(page.getByText('invoice')).toHaveCount(0)
  })

  test('gives a partial answer if only the files found by then are compared', async ({
    app,
    google,
    page,
  }) => {
    google.setDrive(DRIVE)
    google.pageSize = 1
    google.answeredPages = 2
    await app.signIn()
    await app.stopDriveScan('2 files found')
    await page.getByRole('button', { name: 'Compare What Is Ready' }).click()
    await expect(app.title('No duplicates found so far')).toBeVisible()
    await expect(page.getByText("The scan didn't finish, so there may be more.")).toBeVisible()
    await expectNoConclusion(app)
    for (const section of ['Duplicates', 'Home'] as const) {
      await app.goTo(section)
      await expect(page.getByText('2 files in Google Drive were compared.')).toBeVisible()
      await expect(
        page.getByText(
          "The scan stopped early, so other files in Google Drive haven't been checked.",
        ),
      ).toBeVisible()
      await expectNoConclusion(app)
    }
  })

  test('is told from a complete check of both places', async ({ app, folder, google, page }) => {
    google.setDrive(DRIVE.slice(0, 2))
    await app.signIn()
    await folder.write(LOCAL)
    await app.checkFolder('No duplicate files found')
    await app.checkDrive('No duplicate files found')
    await app.goTo('Duplicates')
    await expect(page.getByText('No duplicate files left')).toBeVisible()
    await expect(page.getByText('There may still be copies.')).toHaveCount(0)
    await app.goTo('Home')
    await expect(page.getByText('No duplicate files found')).toBeVisible()
    await expect(page.getByText('Scan stopped early')).toHaveCount(0)
  })
})
