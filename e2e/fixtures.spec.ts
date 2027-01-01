import { readFileSync } from 'node:fs'

import { ACCOUNTS, driveFile } from './fixtures/fake-google.ts'
import { expect, test } from './fixtures/test.ts'
import { GROUPS } from './groups.ts'

/*
 * Checks the tools that the other tests rely on, not the app. A guard that lets everything
 * through, or a folder that stays empty, would otherwise go unnoticed.
 */

test('the folder has real files, and starts empty in every test', async ({ page, folder }) => {
  await page.goto('/sign-in')
  expect(await folder.list()).toEqual([])
  await folder.write({
    'Work/report.txt': 'one',
    'Work/old.txt': 'two',
    'sea.webp': { seed: 1, width: 80, height: 60, type: 'image/webp' },
  })
  await folder.remove('Work/old.txt')
  expect(await folder.list()).toEqual(['Work/report.txt', 'sea.webp'])

  const picture = await page.evaluate(async () => {
    const handle = await window.showDirectoryPicker?.()
    const file = await (await handle?.getFileHandle('sea.webp'))?.getFile()
    if (!file) return null
    const { width, height } = await createImageBitmap(file)
    return { type: file.type, width, height }
  })
  expect(picture).toEqual({ type: 'image/webp', width: 80, height: 60 })
})

test('sign-in and Drive answer without Google', async ({ page, google }) => {
  google.setDrive([driveFile('f1', 'one.txt', 'one'), driveFile('f2', 'two.txt', 'two')])
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL('/home')
  await expect(page.getByText(ACCOUNTS.anna.email).first()).toBeVisible()
  expect(google.requests.map(({ method, path }) => `${method} ${path}`)).toEqual(['GET about'])
})

test('other addresses are refused and noted', async ({ page, network }) => {
  await page.goto('/sign-in')
  const blocked = await page.evaluate(async () => {
    const violation = new Promise<string>((resolve) => {
      const timer = setTimeout(() => resolve(''), 2_000)
      document.addEventListener(
        'securitypolicyviolation',
        (event) => {
          clearTimeout(timer)
          resolve(event.violatedDirective)
        },
        { once: true },
      )
    })
    const outcome = await fetch('https://example.com/collect?name=secret').then(
      () => 'answered',
      () => 'refused',
    )
    return { outcome, directive: await violation }
  })
  expect(blocked.outcome).toBe('refused')
  expect(blocked.directive).toContain('connect-src')
  expect(network.takeUnexpected()).toEqual([])

  const guarded = await page.evaluate(() =>
    fetch('https://accounts.google.com/gsi/other?name=secret').then(
      () => 'answered',
      () => 'refused',
    ),
  )
  expect(guarded).toBe('refused')
  expect(network.takeUnexpected()).toEqual(['GET https://accounts.google.com/gsi/other'])
})

test('Drive refuses everything but reading details and the trash', async ({ page, network }) => {
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL('/home')
  const statuses = await page.evaluate(async () => {
    const signIn = (window as unknown as Record<string, (scope: string) => Promise<unknown>>)
      .__fakeGoogleSignIn
    const answer = await signIn?.('https://www.googleapis.com/auth/drive')
    const { access_token } = answer as { access_token: string }
    const send = async (path: string, method: string) => {
      const headers = { Authorization: `Bearer ${access_token}` }
      const url = `https://www.googleapis.com/drive/v3/${path}`
      return (await fetch(url, { method, headers })).status
    }
    return [await send('files/f1', 'PATCH'), await send('files/f1?alt=media', 'GET')]
  })
  expect(statuses).toEqual([403, 403])
  expect(network.takeUnexpected()).toEqual([
    'Google Drive: PATCH files/f1',
    'Google Drive: GET files/f1?alt',
  ])
})

test('GitHub runs every group of tests', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
  const groups = /^ +group: \[(.+)\]$/m.exec(workflow)?.[1]?.split(', ')
  expect(groups).toEqual(Object.keys(GROUPS))
})
