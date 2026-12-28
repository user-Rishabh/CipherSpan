import { ACCOUNTS, driveFile, type FakeGoogle } from './fixtures/fake-google.ts'
import { readStoredData } from './fixtures/stored-data.ts'
import { expect, test } from './fixtures/test.ts'

const { anna, ben } = ACCOUNTS
const DRIVE = [
  driveFile('i1', 'invoice.pdf', 'An invoice'),
  driveFile('i2', 'invoice copy.pdf', 'An invoice'),
]

test.describe('a sign-in that does not work', () => {
  const failures: readonly {
    title: string
    prepare: (google: FakeGoogle) => void
    message: string
  }[] = [
    {
      title: 'because the user says no',
      prepare: (google) => (google.answer = 'deny'),
      message: "Access wasn't given",
    },
    {
      title: 'because the window is closed',
      prepare: (google) => (google.answer = 'close'),
      message: 'The sign-in window was closed before you finished.',
    },
    {
      title: 'because the permission is left out',
      prepare: (google) => (google.isPermissionLeftOut = true),
      message: 'You signed in, but left out the permission',
    },
    {
      title: 'because Google does not say who it is',
      prepare: (google) =>
        (google.fail = ({ path }) =>
          path === 'about' ? { status: 403, reason: 'forbidden' } : null),
      message: "Google didn't say which account was used",
    },
  ]
  for (const { title, prepare, message } of failures) {
    test(`${title}, opens nothing and saves nothing`, async ({ app, google, page }) => {
      prepare(google)
      await page.goto('/sign-in')
      await page.getByRole('button', { name: 'Continue with Google' }).click()
      await expect(page.getByRole('alert')).toContainText(message)
      await expect(app.title('Sign in to your files')).toBeVisible()
      expect((await readStoredData(page)).databases).toEqual({})
      await page.goto('/activity')
      await expect(page).toHaveURL('/sign-in')

      google.answer = 'allow'
      google.isPermissionLeftOut = false
      google.fail = null
      await app.signInHere(anna.email)
    })
  }
})

test.describe('a sign-in that ends', () => {
  test('after an hour, asks again and keeps the results', async ({ app, google, page }) => {
    await page.clock.install()
    google.setDrive(DRIVE)
    await app.signIn()
    await app.checkDrive('1 duplicate file found')
    const before = google.requests.length
    await page.clock.fastForward('01:00:00')
    await expect(page.getByRole('link', { name: 'Google Drive connection' })).toContainText(
      'Sign-in expired',
    )
    await app.goTo('Duplicates')
    await expect(app.foundAs('Exact copy')).toHaveCount(1)
    expect(google.requests).toHaveLength(before)

    await app.goTo('Google Drive')
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(app.title('1 duplicate file found')).toBeVisible()
    await expect.poll(() => google.requests.length).toBeGreaterThan(before)
    await expect(page.getByRole('link', { name: 'Google Drive connection' })).toContainText(
      'Connected',
    )
  })

  test('because access was withdrawn, stops the scan and says so', async ({
    app,
    google,
    page,
  }) => {
    google.setDrive(DRIVE)
    await app.signIn()
    google.withdrawAccess()
    await app.checkDrive('The scan stopped early')
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'Your Google sign-in expired or was withdrawn.',
    )
    await expect(page.getByRole('link', { name: 'Google Drive connection' })).toContainText(
      'Sign-in expired',
    )
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(app.title('1 duplicate file found')).toBeVisible()
  })

  test('does not let the next account see the results of the first', async ({
    app,
    google,
    page,
  }) => {
    google.setDrive(DRIVE, anna)
    google.setDrive([], ben)
    await app.signIn()
    await app.checkDrive('1 duplicate file found')
    google.withdrawAccess()
    google.account = ben
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(app.title('The scan stopped early')).toBeVisible()
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(page.getByText('You chose another Google account')).toBeVisible()
    await app.signInHere(ben.email)
    for (const section of ['Duplicates', 'Review Files', 'Activity', 'Google Drive'] as const) {
      await app.goTo(section)
      await expect(app.title(section)).toBeVisible()
      expect(await page.content()).not.toContain('invoice')
    }
  })

  test('withdraws the permission when the user disconnects', async ({ app, google, page }) => {
    google.setDrive(DRIVE)
    await app.signIn()
    await app.checkDrive('1 duplicate file found')
    const before = google.requests.length
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await expect(page.getByText('Disconnected. Google has withdrawn the permission.')).toBeVisible()
    await expect(page.getByText('invoice')).toHaveCount(0)
    expect(google.requests).toHaveLength(before)
  })
})

test('a reload ends the sign-in, and nothing opens without a new one', async ({
  app,
  google,
  page,
}) => {
  google.setDrive(DRIVE)
  await app.signIn()
  await app.checkDrive('1 duplicate file found')
  const before = google.requests.length
  await page.reload()
  await expect(app.title('Sign in to your files')).toBeVisible()
  expect(await page.content()).not.toContain(anna.email)
  expect(google.requests).toHaveLength(before)
})
