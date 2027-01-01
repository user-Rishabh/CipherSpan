import type { App } from './fixtures/app.ts'
import { ACCOUNTS, driveFile, type FakeGoogle } from './fixtures/fake-google.ts'
import { listRecords, readStoredData } from './fixtures/stored-data.ts'
import type { TestFolder } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const { anna, ben } = ACCOUNTS
const PLAN = 'The plan of Anna, word for word.'
const INVOICE = 'An invoice for Anna'
const KEPT = 'Work/annas plan.txt'
const COPY = 'Backup/annas plan copy.txt'
const SECOND = 'Downloads/annas plan (1).txt'

/** Words that only the files, the folder and the account of Anna have. */
const TRACES = ['anna', 'Test Folder']
const SECTIONS = [
  'Home',
  'My Computer',
  'Google Drive',
  'Duplicates',
  'Review Files',
  'Activity',
] as const

function fillDrives(google: FakeGoogle): void {
  google.setDrive(
    [
      driveFile('a1', 'annas invoice.pdf', INVOICE),
      driveFile('a2', 'annas invoice copy.pdf', INVOICE),
    ],
    anna,
  )
  google.setDrive([driveFile('b1', 'photo of ben.jpg', 'Only once')], ben)
}

/** Looks at the complete page, with titles and hidden parts, and not only at what is visible. */
async function expectNoTraces(app: App): Promise<void> {
  for (const section of SECTIONS) {
    await app.goTo(section)
    await expect(app.title(section)).toBeVisible()
    const html = (await app.page.content()).toLowerCase()
    for (const trace of TRACES) expect(html, section).not.toContain(trace.toLowerCase())
  }
}

async function changeAccount(app: App, google: FakeGoogle, from: string, to: 'anna' | 'ben') {
  await app.signOut(from)
  google.account = ACCOUNTS[to]
  await app.signInHere(ACCOUNTS[to].email)
}

/** Anna scans both places and selects the extra copies in each. */
async function scanAndSelect(app: App, folder: TestFolder, google: FakeGoogle): Promise<void> {
  fillDrives(google)
  await app.signIn()
  await folder.write({ [KEPT]: PLAN, [COPY]: PLAN, [SECOND]: PLAN })
  await app.checkFolder('2 duplicate files found')
  await app.checkDrive('1 duplicate file found')
  await app.goTo('Review Files')
  await app.reviewTick('annas plan.txt').check()
  await app.reviewTick('annas invoice.pdf').check()
}

/** Removes files in both places. In each, something doesn't work as planned. */
async function removeInBothPlaces(app: App, folder: TestFolder, google: FakeGoogle) {
  await app.continueToRemoval()
  await folder.breakChange('annas plan copy.txt', 'remove')
  await app.confirmDeletion('2 Files')
  await expect(app.outcome('Some files were not deleted')).toBeVisible()

  await app.page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
  google.isAnswerLost = ({ method }) => method === 'PATCH'
  google.fail = ({ method }) =>
    method === 'GET' && google.listChanges().length > 0
      ? { status: 403, reason: 'forbidden' }
      : null
  await app.confirmTrash('1 File')
  await expect(app.result('annas invoice copy.pdf')).toContainText('Result unknown')
  google.isAnswerLost = null
  google.fail = null
}

test('keeps results and selections while the same user looks around', async ({
  app,
  folder,
  google,
}) => {
  await scanAndSelect(app, folder, google)
  for (const section of SECTIONS) await app.goTo(section)
  await app.goTo('Duplicates')
  await expect(app.foundAs('Exact copy')).toHaveCount(2)
  await app.goTo('Review Files')
  await expect(app.reviewTick('annas plan.txt')).toBeChecked()
  await expect(app.reviewTick('annas invoice.pdf')).toBeChecked()
})

test('shows results, selections and activity to their owner only', async ({
  app,
  folder,
  google,
  page,
}) => {
  await scanAndSelect(app, folder, google)
  await removeInBothPlaces(app, folder, google)

  await changeAccount(app, google, anna.email, 'ben')
  await expectNoTraces(app)
  await expect(page.getByText(`Folder:`)).toHaveCount(0)
  await app.goTo('Activity')
  await expect(page.getByText('Nothing removed yet')).toBeVisible()

  // Ben has activity of his own, in the same folder and on the same computer.
  await folder.write({ 'Ben/note.txt': 'A note', 'Ben/note copy.txt': 'A note' })
  await folder.remove(KEPT)
  await folder.remove(COPY)
  await app.checkFolder('1 duplicate file found')
  await app.goTo('Review Files')
  await app.reviewTick('note.txt').check()
  await app.continueToRemoval()
  await app.confirmDeletion('1 File')
  await expect(app.outcome('Duplicates removed')).toBeVisible()

  await changeAccount(app, google, ben.email, 'anna')
  await app.goTo('Activity')
  await expect(page.getByText(`Only activity of ${anna.email}`)).toBeVisible()
  const local = app.history('Deleted from this computer')
  const drive = app.history('Moved to Google Drive Trash')
  // As it was, with what did not work.
  await expect(local.getByText('1 deleted, 32 bytes freed, 1 not deleted')).toHaveCount(1)
  await expect(drive.getByText('0 moved to Trash (0 bytes), 1 not confirmed')).toHaveCount(1)
  await local.locator('summary').filter({ hasText: 'Show files' }).click()
  await drive.locator('summary').filter({ hasText: 'Show files' }).click()
  await expect(app.result(COPY)).toContainText('Not deleted')
  await expect(app.result(SECOND)).toContainText('Deleted')
  await expect(app.result('annas invoice copy.pdf')).toContainText('Result unknown')
  await expect(page.getByText('note copy.txt')).toHaveCount(0)

  // Choices come back as choices of an earlier visit. Nothing of them can be removed right away.
  await app.goTo('My Computer')
  await expect(page.getByRole('button', { name: 'Choose a Folder' })).toBeVisible()
  await app.goTo('Review Files')
  await expect(page.getByText('annas plan.txt').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Auto-Select Duplicates' })).toBeDisabled()
})

test('does not show anything of the previous user by going back', async ({
  app,
  folder,
  google,
  page,
}) => {
  await scanAndSelect(app, folder, google)
  await changeAccount(app, google, anna.email, 'ben')
  let steps = 0
  for (; steps < 20; steps += 1) {
    await page.goBack()
    // The empty page that every new tab begins with.
    if (page.url() === 'about:blank') break
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const html = await page.content()
    for (const trace of ['annas', anna.email, 'Test Folder']) expect(html).not.toContain(trace)
  }
  expect(steps).toBeGreaterThan(2)
})

test('keeps every page closed after signing out, also when it is loaded again', async ({
  app,
  folder,
  google,
  page,
}) => {
  await scanAndSelect(app, folder, google)
  await app.signOut(anna.email)
  await expect(page).toHaveURL(/\/sign-in/)
  await page.reload()
  await expect(app.title('Sign in to your files')).toBeVisible()
  for (const address of ['/activity', '/review', '/duplicates', '/remove-duplicates', '/home']) {
    await page.goto(address)
    await expect(page).toHaveURL('/sign-in')
    expect(await page.content()).not.toContain('annas')
  }
})

test('signs out in every tab of the same user', async ({ app, folder, google, page, context }) => {
  await scanAndSelect(app, folder, google)
  const other = await context.newPage()
  await other.goto('/sign-in')
  await other.getByRole('button', { name: 'Continue with Google' }).click()
  await other.getByRole('link', { name: 'Activity' }).click()
  await expect(other.getByText(`Only activity of ${anna.email}`)).toBeVisible()

  await other.getByRole('button', { name: anna.email }).click()
  await other.getByRole('menuitem', { name: 'Sign Out' }).click()
  await expect(page).toHaveURL(/\/sign-in/)
  expect(await page.content()).not.toContain('annas')
})

test.describe('a guest', () => {
  test('leaves nothing behind after signing out', async ({ app, folder, page }) => {
    await app.openAsGuest()
    await folder.write({ [KEPT]: PLAN, [COPY]: PLAN })
    await app.checkFolder('1 duplicate file found')
    await app.goTo('Review Files')
    await app.reviewTick('annas plan.txt').check()
    await Promise.all([page.waitForEvent('load'), app.signOut('No account')])
    await expect(page).toHaveURL(/\/sign-in/)
    const { databases, sessionStorage } = await readStoredData(page)
    expect(databases).toEqual({})
    expect(JSON.stringify(sessionStorage)).not.toContain('guest')

    await page.getByRole('button', { name: 'Use Without an Account' }).click()
    await expectNoTraces(app)
  })

  test('takes the activity along to the own account, and to no other', async ({
    app,
    folder,
    google,
    page,
  }) => {
    fillDrives(google)
    await app.openAsGuest()
    await folder.write({ [KEPT]: PLAN, [COPY]: PLAN })
    await app.checkFolder('1 duplicate file found')
    await app.goTo('Review Files')
    await app.reviewTick('annas plan.txt').check()
    await app.continueToRemoval()
    await app.confirmDeletion('1 File')
    await expect(app.outcome('Duplicates removed')).toBeVisible()
    await app.goTo('Google Drive')
    await page.getByRole('button', { name: 'Connect Google Drive' }).click()
    await expect(page.getByRole('button', { name: anna.email })).toBeVisible()
    await app.goTo('Activity')
    await expect(app.history('Deleted from this computer')).toContainText('1 deleted')
    const names = Object.keys((await readStoredData(page)).databases)
    expect(names.filter((name) => name.includes('guest:'))).toEqual([])

    await changeAccount(app, google, anna.email, 'ben')
    await expectNoTraces(app)
  })
})

test.describe('changing the account at a bad moment', () => {
  test('during the scans: neither goes on for the next user', async ({ app, folder, google }) => {
    fillDrives(google)
    google.isUnanswered = ({ path }) => path === 'files'
    await app.signIn()
    await folder.write({ [KEPT]: PLAN, [COPY]: PLAN })
    await folder.hold('annas plan.txt', 'reading')
    await app.startFolderCheck()
    await folder.untilHeld('annas plan.txt')
    await app.goTo('Google Drive')
    await app.page.getByRole('button', { name: 'Scan Google Drive' }).click()
    await expect(app.title('Checking Google Drive for duplicates')).toBeVisible()

    google.isUnanswered = null
    await changeAccount(app, google, anna.email, 'ben')
    const before = google.requests.length
    await expectNoTraces(app)
    await app.checkDrive('No duplicate files found')
    const own = google.requests.slice(before)
    expect(own.length).toBeGreaterThan(0)
    expect(new Set(own.map(({ accountId }) => accountId))).toEqual(new Set([ben.id]))
    // What the scan of Anna had found so far was not saved for anybody.
    expect(listRecords(await readStoredData(app.page), `google:${ben.id}`)).toEqual([])
  })

  test('during a removal: waits until it is over', async ({ app, folder, google, page }) => {
    await scanAndSelect(app, folder, google)
    await app.continueToRemoval()
    await folder.holdAfter('annas plan.txt', 3)
    await app.confirmDeletion('2 Files')
    await folder.untilHeld('annas plan.txt')

    await page.getByRole('button', { name: anna.email }).click()
    const item = page.getByRole('menuitem', { name: 'Wait until files are removed' })
    await expect(item).toBeDisabled()
    await page.keyboard.press('Escape')

    // The other way to change accounts: another one in Google's own window.
    google.account = ben
    await app.goTo('Google Drive')
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await page.getByRole('button', { name: 'Connect Google Drive' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'Files are still being removed for the account that is signed in.',
    )
    await expect(page.getByRole('button', { name: anna.email })).toBeVisible()
    await expect(page.getByText(ben.email)).toHaveCount(0)

    await folder.release('annas plan.txt')
    await app.goTo('Activity')
    const history = app.history('Deleted from this computer')
    await expect(history).toContainText('Finished')
    await expect(history).toContainText('2 deleted')
    const stored = await readStoredData(page)
    expect(listRecords(stored, `google:${ben.id}`)).toEqual([])
    await app.signOut(anna.email)
    await app.signInHere(ben.email)
    await expectNoTraces(app)
  })

  test('for the permission to move files: another account is refused', async ({
    app,
    folder,
    google,
    page,
  }) => {
    await scanAndSelect(app, folder, google)
    await app.continueToRemoval()
    google.account = ben
    await page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'You chose another Google account',
    )
    await expect(page.getByRole('button', { name: /^Move .* to Trash$/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: anna.email })).toBeVisible()
    expect(google.listChanges()).toEqual([])
  })
})

test('shows a removal in Drive that was cut off, to its owner only', async ({
  app,
  folder,
  google,
  page,
}) => {
  await scanAndSelect(app, folder, google)
  await app.continueToRemoval()
  await page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
  google.isUnanswered = ({ method }) => method === 'PATCH'
  await app.confirmTrash('1 File')
  await expect.poll(() => google.listChanges().length).toBe(1)
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()
  google.isUnanswered = null

  google.account = ben
  await app.signInHere(ben.email)
  await expectNoTraces(app)

  await changeAccount(app, google, ben.email, 'anna')
  await app.goTo('Activity')
  const history = app.history('Moved to Google Drive Trash')
  await expect(history).toContainText('Cut off')
  await expect(history).toContainText('0 moved to Trash')
  // The list of files is open already, because there is something to look at.
  await expect(app.result('annas invoice copy.pdf')).toContainText('Result unknown')
})
