import type { App } from './fixtures/app.ts'
import {
  ACCOUNTS,
  driveFile,
  driveFolder,
  type DriveRequest,
  type FakeGoogle,
} from './fixtures/fake-google.ts'
import { expect, test } from './fixtures/test.ts'

const INVOICE = 'An invoice over 120 euros'
/** As long as the invoice, but with other words. */
const OTHER = 'An invoice over 980 euros'
const none = { md5Checksum: undefined, sha256Checksum: undefined }
const inFolder = (id: string) => ({ parents: [id] })

/** The kept file, two copies of it, and files that nobody may ever touch. */
const DRIVE = [
  driveFolder('work', 'Work'),
  driveFolder('backup', 'Backup'),
  driveFile('kept', 'invoice.pdf', INVOICE, inFolder('work')),
  driveFile('copy1', 'invoice copy.pdf', INVOICE, inFolder('backup')),
  driveFile('copy2', 'invoice (1).pdf', INVOICE, inFolder('backup')),
  driveFile('other', 'other invoice.pdf', OTHER, inFolder('work')),
  driveFile('notes', 'notes.txt', 'Only once'),
]
const TRASH = (id: string) => `PATCH files/${id} {"trashed":true}`
const isTrashing = ({ method }: DriveRequest) => method === 'PATCH'

/** Scans Drive and selects both copies. Nothing is allowed or confirmed yet. */
async function select(app: App, google: FakeGoogle): Promise<void> {
  google.setDrive(DRIVE)
  await app.signIn()
  await app.checkDrive('2 duplicate files found')
  await app.goTo('Review Files')
  await app.reviewTick('invoice.pdf').check()
  await app.continueToRemoval()
}

/** Gives the wider permission, which the app asks for only here. */
async function allowTrash(app: App): Promise<void> {
  await app.page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
  await expect(app.page.getByText('CipherSpan may move files to Trash')).toBeVisible()
}

/** Files in the trash. All others have to be there, and unchanged. */
function expectTrashed(google: FakeGoogle, ...ids: string[]): void {
  for (const file of DRIVE) {
    expect(google.getFile(file.id)).toEqual({ ...file, trashed: ids.includes(file.id) })
  }
}

/** Activity says the same as the report, and doesn't make more of it. */
async function expectHistory(app: App, status: string, summary: string): Promise<void> {
  await app.goTo('Activity')
  const history = app.history('Moved to Google Drive Trash')
  await expect(history).toContainText(status)
  await expect(history).toContainText(summary)
  await expect(app.history('Deleted from this computer')).toHaveCount(0)
}

test('moves the selected copies to Trash, and never deletes anything', async ({
  app,
  google,
  page,
}) => {
  await select(app, google)
  await expect(page.getByText('You can restore them from Trash for 30 days.')).toBeVisible()
  await expect(app.lines('Files to remove')).toHaveCount(2)
  // Without the wider permission there is nothing to confirm.
  await expect(page.getByRole('button', { name: /^Move .* to Trash$/ })).toHaveCount(0)
  await allowTrash(app)
  expect(google.listChanges()).toEqual([])

  await page.getByRole('button', { name: 'Move 2 Files to Trash' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(`This changes the Google Drive of ${ACCOUNTS.anna.email}`)
  const listed = app.lines('Files to move to Trash, with the copy that is kept')
  await expect(listed).toHaveCount(1)
  await expect(listed.getByText('Goes to Trash')).toHaveCount(2)
  await expect(listed).toContainText('In Google Drive, My Drive/Work')
  await expect(dialog.getByRole('button', { name: 'Move 2 Files to Trash' })).toBeDisabled()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(google.listChanges()).toEqual([])

  await app.confirmTrash('2 Files')
  await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
  await expect(app.detail('Moved to Trash')).toHaveText('2')
  await expect(page.getByText('Nothing was deleted permanently.')).toBeVisible()
  for (const name of ['invoice copy.pdf', 'invoice (1).pdf']) {
    await expect(app.result(name)).toContainText('you kept My Drive/Work/invoice.pdf')
    await expect(app.result(name)).toContainText('Moved to Trash')
  }
  expectTrashed(google, 'copy1', 'copy2')
  // The complete list of what was asked of Google, besides reading.
  expect(google.listChanges().toSorted()).toEqual([TRASH('copy1'), TRASH('copy2')])

  await expectHistory(app, 'Finished', '2 moved to Trash (50 bytes)')
  await expect(app.history('Moved to Google Drive Trash')).not.toContainText('not moved')
  await app.goTo('Review Files')
  await expect(page.getByText('Nothing left to remove')).toBeVisible()
})

test('keeps the copy that the user chose instead of the suggested one', async ({ app, google }) => {
  await select(app, google)
  await app.goTo('Review Files')
  await app.expand(app.reviewCard('invoice.pdf'))
  await expect(app.copyChoice('My Drive/Work/invoice.pdf', 'Remove')).toBeDisabled()
  await app.copyChoice('My Drive/Backup/invoice copy.pdf', 'Keep').click()
  await app.copyChoice('My Drive/Work/invoice.pdf', 'Remove').click()
  await expect(app.copyChoice('My Drive/Backup/invoice copy.pdf', 'Remove')).toBeDisabled()
  await app.continueToRemoval()
  await allowTrash(app)
  await app.confirmTrash('2 Files')
  await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
  expectTrashed(google, 'kept', 'copy2')
})

test('changes nothing if the permission is refused', async ({ app, google, page }) => {
  await select(app, google)
  google.answer = 'deny'
  await page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
  await expect(page.getByRole('alert')).toContainText("You didn't give the permission")
  await expect(page.getByRole('button', { name: /^Move .* to Trash$/ })).toHaveCount(0)
  expect(google.listChanges()).toEqual([])
})

test('never offers files that Google says too little about, or that belong to others', async ({
  app,
  google,
  page,
}) => {
  google.setDrive([
    ...DRIVE,
    // Really copies of the invoice, but nothing proves it.
    driveFile('doubt', 'unverified invoice copy.pdf', INVOICE, none),
    driveFile('foreign', 'shared invoice copy.pdf', INVOICE, { ownedByMe: false }),
  ])
  await app.signIn()
  await app.checkDrive('3 duplicate files found')
  await app.goTo('Review Files')
  await page.getByRole('button', { name: 'Auto-Select Duplicates' }).click()
  await expect(
    page.getByText('2 duplicate files selected across 1 group. 1 recommended copy preserved.'),
  ).toBeVisible()
  await app.expand(app.reviewCard('invoice.pdf'))
  await expect(page.getByText("Stays, it's someone else's file")).toBeVisible()
  await expect(page.getByText('unverified invoice')).toHaveCount(0)

  await app.continueToRemoval()
  await expect(app.lines('Files to remove')).toHaveCount(2)
  await expect(app.lines('Files to remove').filter({ hasText: /unverified|shared/ })).toHaveCount(0)
  await allowTrash(app)
  await app.confirmTrash('2 Files')
  await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
  expect(google.listChanges().toSorted()).toEqual([TRASH('copy1'), TRASH('copy2')])
  await app.goTo('Review Files')
  await expect(page.getByText('unverified invoice')).toHaveCount(0)
})

test.describe('checks again right before it moves a file', () => {
  const changes: readonly {
    title: string
    file: string
    /** Undefined deletes the file. */
    change: Record<string, unknown> | undefined
    reason: string
    /** What still goes. Without the kept file, nothing does. */
    moved: readonly string[]
  }[] = [
    {
      title: 'a copy with other content of the same size',
      file: 'copy1',
      change: driveFile('copy1', 'invoice copy.pdf', OTHER, inFolder('backup')),
      reason: 'The content changed since the scan.',
      moved: ['copy2'],
    },
    {
      title: 'a copy without details',
      file: 'copy1',
      change: none,
      reason: 'Google no longer gives the details needed to check this file.',
      moved: ['copy2'],
    },
    {
      title: 'a copy that is gone',
      file: 'copy1',
      change: undefined,
      reason: 'The file no longer exists, or you no longer have access to it.',
      moved: ['copy2'],
    },
    {
      title: 'every copy if the kept file changed',
      file: 'kept',
      change: driveFile('kept', 'invoice.pdf', OTHER, inFolder('work')),
      reason: 'The file to keep changed since the scan.',
      moved: [],
    },
    {
      title: 'every copy if the kept file is in Trash',
      file: 'kept',
      change: { trashed: true },
      reason: 'The file to keep is in Trash.',
      moved: [],
    },
    {
      title: 'every copy if the kept file is gone',
      file: 'kept',
      change: undefined,
      reason: 'The file to keep no longer exists, or you no longer have access to it.',
      moved: [],
    },
  ]
  for (const { title, file, change, reason, moved } of changes) {
    test(`and skips ${title}`, async ({ app, google }) => {
      await select(app, google)
      await allowTrash(app)
      google.changeFile(file, change)
      await app.confirmTrash('2 Files')
      await expect(app.outcome('Some files were not moved')).toBeVisible()
      await expect(app.detail('Moved to Trash')).toHaveText(String(moved.length))
      await expect(app.detail('Needs attention')).toHaveText(String(2 - moved.length))
      await expect(app.result('invoice copy.pdf')).toContainText(reason)
      expect(google.listChanges()).toEqual(moved.map(TRASH))
      await expectHistory(
        app,
        'Finished',
        `${moved.length} moved to Trash (${moved.length * 25} bytes), ${2 - moved.length} not confirmed or not moved`,
      )
    })
  }
})

test('goes on after Google refuses one file, and reports it', async ({ app, google }) => {
  await select(app, google)
  await allowTrash(app)
  google.fail = (request) =>
    isTrashing(request) && request.path === 'files/copy1'
      ? { status: 403, reason: 'insufficientFilePermissions' }
      : null
  await app.confirmTrash('2 Files')
  await expect(app.outcome('Some files were not moved')).toBeVisible()
  await expect(app.result('invoice copy.pdf')).toContainText('Google refused to move this file.')
  await expect(app.result('invoice copy.pdf')).toContainText('Not moved')
  await expect(app.result('invoice (1).pdf')).toContainText('Moved to Trash')
  expectTrashed(google, 'copy2')
  await expectHistory(app, 'Finished', '1 moved to Trash (25 bytes), 1 not confirmed or not moved')
})

test('stops if the permission is withdrawn', async ({ app, google, page }) => {
  await select(app, google)
  await allowTrash(app)
  google.fail = (request) => (isTrashing(request) ? { status: 401, reason: 'authError' } : null)
  await app.confirmTrash('2 Files')
  await expect(app.outcome('Stopped early')).toBeVisible()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    'The permission expired or was withdrawn, so the removal stopped.',
  )
  await expect(app.detail('Moved to Trash')).toHaveText('0')
  await expect(app.detail('Not reached')).toHaveText('1')
  expectTrashed(google)
  await expectHistory(
    app,
    'Stopped early',
    '0 moved to Trash (0 bytes), 2 not confirmed or not moved',
  )
})

test('stops when the user says so, and says what was not reached', async ({
  app,
  google,
  page,
}) => {
  await select(app, google)
  await allowTrash(app)
  // Files of one group follow each other, so the first is done when Google falls silent.
  google.isUnanswered = ({ method }) => method === 'GET' && google.listChanges().length > 0
  await app.confirmTrash('2 Files')
  await expect.poll(() => google.listChanges().length).toBe(1)
  await expect.poll(() => google.requests.at(-1)?.method).toBe('GET')
  await expect(app.outcome('Moving files to Trash')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()

  await expect(app.outcome('You stopped the removal')).toBeVisible()
  await expect(app.detail('Moved to Trash')).toHaveText('1')
  await expect(app.detail('Not reached')).toHaveText('1')
  expect(google.listChanges()).toHaveLength(1)
  await expectHistory(
    app,
    'Stopped by you',
    '1 moved to Trash (25 bytes), 1 not confirmed or not moved',
  )
})

test.describe('if the answer of Google gets lost', () => {
  test.beforeEach(async ({ app, google, page }) => {
    await select(app, google)
    await page.getByRole('button', { name: "Don't remove invoice (1).pdf" }).click()
    await allowTrash(app)
    google.isAnswerLost = isTrashing
  })

  test('looks again, and does not ask twice', async ({ app, google }) => {
    await app.confirmTrash('1 File')
    await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
    expect(google.listChanges()).toEqual([TRASH('copy1')])
  })

  test('says that the result is unknown if it cannot look', async ({ app, google }) => {
    google.fail = ({ method }) =>
      method === 'GET' && google.listChanges().length > 0
        ? { status: 403, reason: 'forbidden' }
        : null
    await app.confirmTrash('1 File')
    await expect(app.result('invoice copy.pdf')).toContainText('Result unknown')
    await expect(app.result('invoice copy.pdf')).toContainText('Check Trash in Google Drive.')
    await expect(app.outcome('Duplicates moved to Trash')).toHaveCount(0)
    await expect(app.detail('Moved to Trash')).toHaveText('0')
    await app.goTo('Activity')
    await expect(app.history('Moved to Google Drive Trash')).toContainText(
      '0 moved to Trash (0 bytes), 1 not confirmed or not moved',
    )
  })
})

test.describe('a file that is on this computer and in Google Drive', () => {
  const COPY = 'Work/invoice.pdf'

  test.beforeEach(async ({ app, folder, google }) => {
    google.setDrive([driveFile('twin', 'old invoice.pdf', INVOICE), ...DRIVE.slice(-1)])
    await app.signIn()
    await folder.write({ [COPY]: INVOICE, 'notes.txt': 'Something else' })
    await app.checkFolder('No duplicate files found')
    await app.checkDrive('No duplicate files found')
    await app.startComparison()
    await expect(app.comparison('1 file is in both places')).toBeVisible()
    await app.page.getByRole('main').getByRole('link', { name: 'Review Files' }).click()
    await app.expand(app.page.getByRole('article'))
    await expect(app.page.getByText('Stays on this computer')).toBeVisible()
    await app.copyChoice('My Drive/old invoice.pdf', 'Remove').click()
    await app.page.getByRole('link', { name: 'Continue' }).click()
    await allowTrash(app)
    await app.page.getByRole('button', { name: 'Move 1 File to Trash' }).click()
    const dialog = app.page.getByRole('dialog')
    await dialog.getByRole('checkbox', { name: /^I have checked this list/ }).check()
    // A synced folder would lose its copy as well, so this needs an answer of its own.
    await expect(dialog.getByRole('button', { name: 'Move 1 File to Trash' })).toBeDisabled()
    await dialog.getByRole('checkbox', { name: /isn't synced with Google Drive/ }).check()
  })

  test('goes only from Google Drive', async ({ app, folder, google, page }) => {
    await page.getByRole('dialog').getByRole('button', { name: 'Move 1 File to Trash' }).click()
    await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
    await expect(app.result('old invoice.pdf')).toContainText(`you kept ${COPY} on this computer`)
    expect(google.listChanges()).toEqual([TRASH('twin')])
    expect(await folder.list()).toEqual([COPY, 'notes.txt'])
    await expectHistory(app, 'Finished', '1 moved to Trash (25 bytes)')
  })

  test('stays if the copy on this computer changed meanwhile', async ({
    app,
    folder,
    google,
    page,
  }) => {
    await folder.write({ [COPY]: OTHER })
    await page.getByRole('dialog').getByRole('button', { name: 'Move 1 File to Trash' }).click()
    await expect(app.outcome('Some files were not moved')).toBeVisible()
    await expect(app.result('old invoice.pdf')).toContainText(
      'The file to keep changed since the scan.',
    )
    expect(google.listChanges()).toEqual([])
  })
})

test('lists removals in both places apart, with what was done', async ({
  app,
  folder,
  google,
  page,
}) => {
  await select(app, google)
  await folder.write({ 'Work/plan.txt': 'A plan', 'Backup/plan copy.txt': 'A plan' })
  await app.checkFolder('1 duplicate file found')
  await app.goTo('Review Files')
  await app.reviewTick('plan.txt').check()
  await app.continueToRemoval()
  await app.confirmDeletion('1 File')
  await expect(app.outcome('Duplicates removed')).toBeVisible()
  // One confirmation is never good for the other place.
  expect(google.listChanges()).toEqual([])
  await allowTrash(app)
  await app.confirmTrash('2 Files')
  await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()

  await app.goTo('Activity')
  await expect(page.getByText(`Only activity of ${ACCOUNTS.anna.email}`)).toBeVisible()
  const local = app.history('Deleted from this computer')
  const drive = app.history('Moved to Google Drive Trash')
  await expect(local).toContainText('1 deleted, 6 bytes freed')
  await expect(drive).toContainText('2 moved to Trash (50 bytes)')
  await local.locator('summary').filter({ hasText: 'Show files' }).click()
  await drive.locator('summary').filter({ hasText: 'Show files' }).click()
  await expect(local.getByText('Test Folder/Backup/plan copy.txt')).toBeVisible()
  await expect(local.getByText('invoice')).toHaveCount(0)
  await expect(drive.getByText('Backup/invoice copy.pdf')).toBeVisible()
  await expect(drive.getByText('plan')).toHaveCount(0)
})
