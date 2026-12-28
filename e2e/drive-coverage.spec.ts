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
