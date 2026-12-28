import type { App } from './fixtures/app.ts'
import { ACCOUNTS, driveFile } from './fixtures/fake-google.ts'
import type { FolderContent, TestFolder } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const FOLDER: FolderContent = {
  'report.txt': 'The same report, word for word.',
  'Old/report copy.txt': 'The same report, word for word.',
  'sea.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
  'sea small.webp': { seed: 1, width: 400, height: 300, type: 'image/webp' },
}
const ANSWER = '1 duplicate and 1 similar files found'

/** Checks the folder, keeps both pictures and selects the extra copy of the report. */
async function checkAndDecide(app: App, folder: TestFolder): Promise<void> {
  await folder.write(FOLDER)
  await app.checkFolder(ANSWER)
  await app.goTo('Duplicates')
  await app.expand(app.foundAs('Similar'))
  await app.foundAs('Similar').getByRole('button', { name: 'Keep Both' }).click()
  await app.goTo('Review Files')
  await app.reviewTick('report').check()
  await expectDecisions(app)
}

/** Both results are there, and so is what the user decided about them. */
async function expectDecisions(app: App): Promise<void> {
  await app.goTo('Duplicates')
  await expect(app.foundAs('Exact copy').filter({ hasText: 'My Computer' })).toHaveCount(1)
  const similar = app.foundAs('Similar')
  await expect(similar).toHaveCount(1)
  await expect(similar).toContainText('You have looked at this')
  await app.expand(similar)
  await expect(similar.getByText('You keep both')).toBeVisible()
  await app.goTo('Review Files')
  await expect(app.reviewTick('report')).toBeChecked()
}

/** Nothing on any page says what somebody else has scanned or decided. */
async function expectNoTraces(app: App, email: string): Promise<void> {
  const { page } = app
  const expectClean = async () => {
    for (const text of [email, 'report', 'sea.jpg', 'Test Folder']) {
      await expect(page.getByText(text)).toHaveCount(0)
    }
  }
  await app.goTo('Duplicates')
  await expect(page.getByText('Nothing scanned yet')).toBeVisible()
  await expectClean()
  await app.goTo('Review Files')
  await expect(page.getByText('Nothing to review yet')).toBeVisible()
  await expectClean()
  await app.goTo('My Computer')
  await expect(page.getByRole('button', { name: 'Choose a Folder' })).toBeVisible()
  await expectClean()
  await app.goTo('Google Drive')
  await expect(page.getByRole('button', { name: 'Scan Google Drive' })).toBeVisible()
  await expectClean()
  await app.goTo('Home')
  await expect(app.title('Home')).toBeVisible()
  await expectClean()
}

test.describe('a guest with results connects Google Drive', () => {
  test('and keeps similar pictures, selections and decisions', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive([
      driveFile('d1', 'invoice.pdf', 'An invoice'),
      driveFile('d2', 'invoice (1).pdf', 'An invoice'),
    ])
    await app.openAsGuest()
    await checkAndDecide(app, folder)

    await app.goTo('Google Drive')
    await page.getByRole('button', { name: 'Connect Google Drive' }).click()
    await expect(page.getByRole('button', { name: 'Scan Google Drive' })).toBeVisible()
    await expect(page.getByRole('button', { name: ACCOUNTS.anna.email })).toBeVisible()
    await expectDecisions(app)

    await app.checkDrive('1 duplicate file found')
    await expectDecisions(app)
    await app.goTo('Duplicates')
    await expect(app.foundAs('Exact copy').filter({ hasText: 'Google Drive' })).toHaveCount(1)
    await app.goTo('My Computer')
    await expect(app.title(ANSWER)).toBeVisible()
  })

  test('and keeps them if the sign-in window is closed', async ({ app, folder, google, page }) => {
    google.answer = 'close'
    await app.openAsGuest()
    await checkAndDecide(app, folder)
    await app.goTo('Google Drive')
    await page.getByRole('button', { name: 'Connect Google Drive' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'The sign-in window was closed before you finished.',
    )
    await expectDecisions(app)
  })
})

test.describe('another account', () => {
  test('sees nothing after a sign-out, and the first one gets its choices back', async ({
    app,
    folder,
    google,
  }) => {
    await app.signIn()
    await checkAndDecide(app, folder)

    await app.signOut(ACCOUNTS.anna.email)
    google.account = ACCOUNTS.ben
    await app.signInHere(ACCOUNTS.ben.email)
    await expectNoTraces(app, ACCOUNTS.anna.email)

    // The same files, so choices that were not kept apart would show up now.
    await app.checkFolder(ANSWER)
    await app.goTo('Duplicates')
    await expect(app.foundAs('Similar')).not.toContainText('You have looked at this')
    await app.expand(app.foundAs('Similar'))
    await expect(app.foundAs('Similar').getByRole('button', { name: 'Keep Both' })).toBeVisible()
    await app.goTo('Review Files')
    await expect(app.reviewTick('report')).not.toBeChecked()

    await app.signOut(ACCOUNTS.ben.email)
    google.account = ACCOUNTS.anna
    await app.signInHere(ACCOUNTS.anna.email)
    await app.checkFolder(ANSWER)
    await app.goTo('Duplicates')
    await expect(app.foundAs('Similar')).toContainText('You have looked at this')
  })

  test('lands on Home, not on the page that the previous one had open', async ({
    app,
    google,
    page,
  }) => {
    await app.signIn()
    await app.goTo('Review Files')
    await expect(page).toHaveURL('/review')
    await app.signOut(ACCOUNTS.anna.email)
    google.account = ACCOUNTS.ben
    await app.signInHere(ACCOUNTS.ben.email)
    await expect(page).toHaveURL('/home')
    await expect(app.title('Home')).toBeVisible()

    // The same for somebody who goes on without an account.
    await app.goTo('Duplicates')
    await expect(page).toHaveURL('/duplicates')
    await app.signOut(ACCOUNTS.ben.email)
    await page.getByRole('button', { name: 'Use Without an Account' }).click()
    await expect(page).toHaveURL('/home')
  })

  test('that is chosen while connecting sees nothing of the previous one', async ({
    app,
    folder,
    google,
    page,
  }) => {
    google.setDrive([driveFile('d1', 'salary report.pdf', 'Private')], ACCOUNTS.anna)
    await app.signIn()
    await checkAndDecide(app, folder)
    await app.checkDrive('No duplicate files found')
    await page.getByRole('button', { name: 'Disconnect' }).click()

    google.account = ACCOUNTS.ben
    await page.getByRole('button', { name: 'Connect Google Drive' }).click()
    await expect(page).toHaveURL(/\/sign-in/)
    await expect(page.getByText('You chose another Google account')).toBeVisible()
    await app.signInHere(ACCOUNTS.ben.email)
    await expect(page).toHaveURL('/home')
    await expectNoTraces(app, ACCOUNTS.anna.email)
  })
})

test('an address that was opened before signing in is still opened afterwards', async ({
  app,
  page,
}) => {
  await page.goto('/review')
  await app.signInHere(ACCOUNTS.anna.email)
  await expect(page).toHaveURL('/review')
})
