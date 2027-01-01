import { createHash } from 'node:crypto'

import type { App } from './fixtures/app.ts'
import { driveFile } from './fixtures/fake-google.ts'
import type { FolderContent } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const NOT_READ = 'Not read: the only file of this size'
const FILM = 'A film that is only once in this folder.'
const SONG = 'A song.'
const NOTE = 'A note, short.'
const REPORT = 'The same report, word for word.'
const FOLDER: FolderContent = {
  'film.mp4': FILM,
  'song.mp3': SONG,
  'report.txt': REPORT,
  'report copy.txt': REPORT,
  'sea.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  'sea small.webp': { seed: 1, width: 400, height: 300, type: 'image/webp' },
}
const ANSWER = '1 duplicate and 1 similar files found'
const sha256 = (content: string | Buffer) => createHash('sha256').update(content).digest('hex')
const md5 = (content: string | Buffer) => createHash('md5').update(content).digest('hex')

/** One line of the comparison, or of the files that could not be compared. */
const compared = (app: App, place: string) => app.page.getByRole('button', { name: place })

test.describe('checking a folder', () => {
  test('skips files with a size of their own, but reads every picture', async ({
    app,
    folder,
    page,
  }) => {
    await app.openAsGuest()
    await folder.write(FOLDER)
    await app.checkFolder(ANSWER)
    expect(await folder.listOpenedToRead()).toEqual([
      'report copy.txt',
      'report.txt',
      'sea small.webp',
      'sea.jpg',
    ])

    await expect(page.getByText('4 files were read in full. 2 files were not read')).toBeVisible()
    await app.showTechnicalList()
    await expect(app.fileRow('film.mp4')).toContainText(NOT_READ)
    await expect(app.fileRow('song.mp3')).toContainText(NOT_READ)
    for (const name of ['report.txt', 'report copy.txt']) {
      await expect(app.fileRow(name)).toContainText(`SHA-256: ${sha256(REPORT)}`)
    }
    // Both pictures have a size of their own as well.
    for (const name of ['sea.jpg', 'sea small.webp']) {
      await expect(app.fileRow(name)).toContainText(/SHA-256: [0-9a-f]{64}/)
    }
  })

  test('reads files of the same size to the very last byte', async ({ app, folder }) => {
    // More than one part of 4 MB, and different only in the middle (past the 16 KB head/tail pre-filter).
    const film = Buffer.alloc(5 * 1024 * 1024, 'film')
    const other = Buffer.from(film)
    other[Math.floor(other.length / 2)] = 0
    await app.openAsGuest()
    await folder.write({ 'film.mp4': film, 'film copy.mp4': film, 'other film.mp4': other })
    await app.checkFolder('1 duplicate file found')

    await app.showTechnicalList()
    await expect(app.fileRow('film.mp4')).toContainText(sha256(film))
    await expect(app.fileRow('film copy.mp4')).toContainText(sha256(film))
    await expect(app.fileRow('other film.mp4')).toContainText(sha256(other))
    await app.openDetails('How your files were compared')
    await expect(app.detail('Data read')).toHaveText('15 MB')

    await app.goTo('Duplicates')
    await expect(app.found).toHaveCount(1)
    await expect(app.found).toContainText('2 copies, 5 MB each')
  })

  test('tells skipped, checked and failed files apart, and tries failed ones again', async ({
    app,
    folder,
    page,
  }) => {
    const letter = 'A letter with the same length!!'
    expect(letter).toHaveLength(REPORT.length)
    await app.openAsGuest()
    await folder.write({
      'film.mp4': FILM,
      'report.txt': REPORT,
      'locked.txt': REPORT,
      'moved.txt': REPORT,
      'edited.txt': REPORT,
    })
    await folder.refuse('locked.txt', 'reading')
    // These two are really changed between the list and the reading.
    await folder.hold('moved.txt', 'reading')
    await folder.hold('edited.txt', 'reading')
    await app.startFolderCheck()
    await expect(app.currentStep).toHaveText('Looking inside them')
    await folder.remove('moved.txt')
    await folder.write({ 'edited.txt': `${letter} And more.` })
    await folder.release('moved.txt')
    await folder.release('edited.txt')
    await expect(app.title("Some files couldn't be checked")).toBeVisible()

    await expect(
      page.getByText("3 files couldn't be checked, so they were left out."),
    ).toBeVisible()
    await app.openDetails("Files that couldn't be checked")
    const issues = page.getByRole('listitem')
    await expect(issues.filter({ hasText: 'locked.txt' })).toContainText(
      "Your computer didn't allow access",
    )
    await expect(issues.filter({ hasText: 'moved.txt' })).toContainText(
      'Moved or deleted since the scan',
    )
    await expect(issues.filter({ hasText: 'edited.txt' })).toContainText('Changed since the scan')
    await app.openDetails('How your files were compared')
    await expect(app.detail('Files hashed')).toHaveText('1')
    await expect(app.detail('Not read, only file of its size')).toHaveText('1')
    await expect(app.detail('Failed')).toHaveText('3')

    await app.showTechnicalList()
    await expect(app.fileRow('film.mp4')).toContainText(NOT_READ)
    await expect(app.fileRow('report.txt')).toContainText(sha256(REPORT))
    await expect(app.fileRow('locked.txt')).toContainText("Your computer didn't allow access")
    await expect(app.fileRow('locked.txt')).not.toContainText('SHA-256')

    await folder.allow('locked.txt')
    await page.getByRole('button', { name: 'Try those again' }).click()
    await expect(app.title('1 duplicate file found')).toBeVisible()
    await expect(
      page.getByText("2 files couldn't be checked, so they were left out."),
    ).toBeVisible()
  })
})

test.describe('comparing with Google Drive', () => {
  test('reads a skipped file that could be in Drive, and keeps everything else', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive([driveFile('d1', 'holiday.mp4', FILM)])
    await app.signIn()
    await folder.write(FOLDER)
    await app.checkFolder(ANSWER)
    await app.goTo('Duplicates')
    await app.expand(app.foundAs('Similar'))
    await app.foundAs('Similar').getByRole('button', { name: 'Not Similar' }).click()
    await app.goTo('Review Files')
    await app.reviewTick('report').check()
    await app.checkDrive('No duplicate files found')
    expect(await folder.listOpenedToRead()).not.toContain('film.mp4')

    await folder.hold('film.mp4', 'reading')
    await app.startComparison()
    await expect(app.title('Comparing Test Folder with Google Drive')).toBeVisible()
    await expect(page.getByText('0 of 1 files read')).toBeVisible()
    await folder.release('film.mp4')
    await expect(app.comparison('1 file is in both places')).toBeVisible()
    await compared(app, '1 on this computer, 1 in Google Drive').click()
    await expect(page.getByRole('cell', { name: 'film.mp4' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'holiday.mp4' })).toBeVisible()
    const read = await folder.listOpenedToRead()
    expect(read).toContain('film.mp4')
    expect(read).not.toContain('song.mp3')

    await app.goTo('Duplicates')
    await expect(app.foundAs('Exact copy')).toHaveCount(1)
    await expect(app.foundAs('Exact copy')).toContainText('2 copies, 31 bytes each')
    await expect(app.foundAs('Similar')).toContainText('You have looked at this')
    await app.expand(app.foundAs('Similar'))
    await expect(page.getByText('You said they are not similar')).toBeVisible()
    await app.goTo('Review Files')
    await expect(app.reviewTick('report')).toBeChecked()
    await app.goTo('My Computer')
    await expect(app.title(ANSWER)).toBeVisible()
    await expect(page.getByText('5 files were read in full. 1 file was not read')).toBeVisible()
  })

  test('reads it with the folder if Drive was scanned first', async ({ app, folder, google }) => {
    google.setDrive([driveFile('d1', 'holiday.mp4', FILM)])
    await app.signIn()
    await app.checkDrive('No duplicate files found')
    await folder.write({ 'film.mp4': FILM, 'song.mp3': SONG })
    await app.checkFolder('No duplicate files found')
    expect(await folder.listOpenedToRead()).toEqual(['film.mp4'])
  })

  test('says what is missing if Google sends too few details', async ({
    app,
    folder,
    google,
    page,
  }) => {
    const none = { md5Checksum: undefined, sha256Checksum: undefined }
    google.setDrive([
      driveFile('d1', 'holiday.mp4', FILM, none),
      driveFile('d2', 'unknown.bin', 'Any', { ...none, size: undefined }),
      driveFile('d3', 'other.bin', 'Something with every detail'),
    ])
    await app.signIn()
    await folder.write({ 'film.mp4': FILM, 'song.mp3': SONG })
    await app.checkFolder('No duplicate files found')
    await app.checkDrive("Some files couldn't be compared")
    await expect(app.detail('Files that can be compared')).toHaveText('1')

    await app.startComparison()
    await expect(app.comparison('No file is in both places')).toBeVisible()
    await expect(page.getByText('Google gives no size for 1 Drive file')).toBeVisible()
    await page.getByRole('button', { name: /^Match not confirmed/ }).click()
    await expect(app.fileRow('holiday.mp4')).toContainText('Too few details from Google')
    await expect(app.fileRow('holiday.mp4')).toContainText(
      '1 file on this computer has the same size',
    )
  })

  test('compares MD5 only with MD5, and SHA-256 only with SHA-256', async ({
    app,
    folder,
    google,
    page,
  }) => {
    const pair = 'The same content, described in two ways'
    google.setDrive([
      // The same content twice, but the two have no kind of checksum in common.
      driveFile('p1', 'only md5.bin', pair, { sha256Checksum: undefined }),
      driveFile('p2', 'only sha.bin', pair, { md5Checksum: undefined }),
      driveFile('s1', 'song in drive.mp3', SONG, { sha256Checksum: undefined }),
      // One checksum in the place of the other. Neither may count.
      driveFile('f1', 'swapped.mp4', FILM, {
        md5Checksum: sha256(FILM),
        sha256Checksum: md5(FILM),
      }),
      // The MD5 fits, but SHA-256 says that it is something else. SHA-256 is stronger.
      driveFile('n1', 'other note.txt', NOTE, { sha256Checksum: sha256('Something else') }),
      // SHA-256 fits, but the MD5 can't belong to the same content.
      driveFile('r1', 'disputed.txt', REPORT, { md5Checksum: md5('Something else') }),
    ])
    await app.signIn()
    await folder.write({
      'film.mp4': FILM,
      'song.mp3': SONG,
      'report.txt': REPORT,
      'note.txt': NOTE,
    })
    await app.checkFolder('No duplicate files found')
    await app.checkDrive("Some files couldn't be compared")
    await app.goTo('Duplicates')
    await expect(app.found).toHaveCount(0)
    await app.openDetails("2 files couldn't be fully checked")
    const issues = page.getByRole('listitem')
    for (const name of ['only md5.bin', 'only sha.bin']) {
      await expect(issues.filter({ hasText: name })).toContainText('Not enough details to compare')
    }

    await app.startComparison()
    await expect(app.comparison('1 file is in both places')).toBeVisible()
    await compared(app, '1 on this computer, 1 in Google Drive').click()
    await expect(page.getByRole('cell', { name: 'song in drive.mp3' })).toBeVisible()
    await app.openDetails(/^Technical details$/)
    await expect(app.detail('Compared by')).toHaveText('MD5')
    await expect(page.getByText(md5(SONG), { exact: true })).toBeVisible()

    await page.getByRole('button', { name: /^Match not confirmed/ }).click()
    await expect(app.fileRow('swapped.mp4')).toContainText('Too few details from Google')
    await expect(app.fileRow('disputed.txt')).toContainText('The details disagree')
    await expect(app.fileRow('report.txt')).toContainText('The details disagree')
    await expect(page.getByText('other note.txt')).toHaveCount(0)
  })
})

test.describe('a file that does not arrive', () => {
  const STUCK: FolderContent = { 'online.txt': REPORT, 'report.txt': REPORT, 'copy.txt': REPORT }

  test('is given up after 3 minutes, and the others are still compared', async ({
    app,
    folder,
    page,
  }) => {
    // Lets the test move the clock of the page. Otherwise it goes on as usual.
    await page.clock.install()
    await app.openAsGuest()
    await folder.write(STUCK)
    await folder.hold('online.txt', 'reading')
    await app.startFolderCheck()
    await expect(app.currentStep).toHaveText('Looking inside them')
    await expect.poll(() => folder.listOpenedToRead()).toContain('online.txt')
    await page.clock.fastForward('02:30')
    await expect(app.currentStep).toHaveText('Looking inside them')

    await page.clock.fastForward('00:31')
    await expect(app.title('1 duplicate file found')).toBeVisible()
    await expect(page.getByText("1 file couldn't be checked, so it was left out.")).toBeVisible()
    await app.openDetails("Files that couldn't be checked")
    await expect(page.getByRole('listitem').filter({ hasText: 'online.txt' })).toContainText(
      'No data arrived for 3 minutes. It may only be stored online.',
    )
  })

  test('is given up as well if it opens, but its content never comes', async ({
    app,
    folder,
    page,
  }) => {
    await app.openAsGuest()
    await folder.write(STUCK)
    await folder.withholdContent('online.txt')
    await app.checkFolder('1 duplicate file found')
    await app.openDetails("Files that couldn't be checked")
    await expect(page.getByRole('listitem').filter({ hasText: 'online.txt' })).toContainText(
      'No data arrived for 3 minutes.',
    )

    // The worker that got stuck was replaced, so nothing is lost if the file comes later.
    await folder.deliverContent('online.txt')
    await page.getByRole('button', { name: 'Try those again' }).click()
    await expect(app.title('2 duplicate files found')).toBeVisible()
  })

  test('does not keep Stop from working', async ({ app, folder, page }) => {
    await app.openAsGuest()
    await folder.write(STUCK)
    await folder.hold('online.txt', 'reading')
    await app.startFolderCheck()
    await expect.poll(() => folder.listOpenedToRead()).toContain('online.txt')
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(app.title('You stopped the check')).toBeVisible({ timeout: 2_000 })

    await folder.release('online.txt')
    await page.getByRole('button', { name: 'Continue', exact: true }).click()
    await expect(app.title('2 duplicate files found')).toBeVisible()
  })

  test('does not keep Stop from working in a comparison with Drive', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive([driveFile('d1', 'holiday.mp4', FILM)])
    await app.signIn()
    await folder.write(FOLDER)
    await app.checkFolder(ANSWER)
    await app.checkDrive('No duplicate files found')
    await folder.hold('film.mp4', 'reading')
    await app.startComparison()
    await page.getByRole('button', { name: 'Stop' }).click()
    await expect(app.comparison('No file is in both places')).toBeVisible({
      timeout: 2_000,
    })
    await expect(
      page.getByText("1 file on this computer could have a copy in Google Drive, but wasn't read."),
    ).toBeVisible()

    await folder.release('film.mp4')
    await page.getByRole('button', { name: 'Read And Compare' }).click()
    await expect(app.comparison('1 file is in both places')).toBeVisible()
  })
})
