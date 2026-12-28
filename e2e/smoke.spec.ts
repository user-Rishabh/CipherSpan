import { expect, test } from './fixtures/test.ts'

test('the built app opens', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('CipherSpan')
  await expect(
    page.getByRole('heading', { level: 1, name: 'Find every duplicate. Keep the right one.' }),
  ).toBeVisible()
})

test('a guest gets from the sign-in page into the app', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Use Without' }).click()
  await expect(page).toHaveURL('/home')
  await expect(page.getByRole('link', { name: 'My Computer' }).first()).toBeVisible()
})

test.describe('on a first visit', () => {
  test.use({ isFirstVisit: true })

  test('a guest is welcomed', async ({ page }) => {
    await page.goto('/sign-in')
    await page.getByRole('button', { name: 'Use Without' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
})
