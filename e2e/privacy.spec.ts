import { createHash } from 'node:crypto'

import type { Request } from '@playwright/test'

import type { App } from './fixtures/app.ts'
import { ACCOUNTS, driveFile, type FakeGoogle } from './fixtures/fake-google.ts'
import { listRecords, readStoredData } from './fixtures/stored-data.ts'
import type { TestFolder } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const { anna, ben } = ACCOUNTS
const DIARY = 'Dear diary, SECRET-CONTENT nobody may read this.'
const UNIQUE = 'SECRET-CONTENT of a file that is there only once'
const DRIVE_CONTENT = 'SECRET-CONTENT of an invoice'
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

/** Uses everything that could send or save something: both scans, choices and both removals. */
async function useEverything(app: App, folder: TestFolder, google: FakeGoogle): Promise<void> {
  google.setDrive([
    driveFile('i1', 'invoice.pdf', DRIVE_CONTENT),
    driveFile('i2', 'invoice copy.pdf', DRIVE_CONTENT),
    driveFile('d1', 'uploaded diary.txt', DIARY),
  ])
  await app.signIn()
  await folder.write({
    'Work/diary.txt': DIARY,
    'Backup/diary copy.txt': DIARY,
    'lonely file.txt': UNIQUE,
    'holiday photo.jpg': { seed: 1, width: 1200, height: 900, type: 'image/jpeg' },
    'holiday small.webp': { seed: 1, width: 400, height: 300, type: 'image/webp' },
  })
  await app.checkFolder('1 duplicate and 1 similar files found')
  await app.goTo('Duplicates')
  await app.expand(app.foundAs('Similar'))
  await app.foundAs('Similar').getByRole('button', { name: 'Keep Both' }).click()
  await app.checkDrive('1 duplicate file found')
  await app.startComparison()
  await expect(app.comparison('1 file is in both places')).toBeVisible()
  await app.goTo('Review Files')
  await app.expand(app.reviewCard('diary.txt'))
  await app.page.getByRole('button', { name: 'Preview Work/diary.txt' }).click()
  await expect(app.page.getByRole('dialog').getByText(DIARY)).toBeVisible()
  await app.page.keyboard.press('Escape')
  await app.reviewTick('diary.txt').check()
  await app.reviewTick('invoice.pdf').check()
  await app.continueToRemoval()
  await app.confirmDeletion('1 File')
  await expect(app.outcome('Duplicates removed')).toBeVisible()
  await app.page.getByRole('button', { name: 'Allow Moving to Trash' }).click()
  await app.confirmTrash('1 File')
  await expect(app.outcome('Duplicates moved to Trash')).toBeVisible()
}

test('sends no content, name or fingerprint of a local file anywhere', async ({
  app,
  baseURL,
  context,
  folder,
  google,
}) => {
  const requests: Request[] = []
  context.on('request', (request) => requests.push(request))
  await useEverything(app, folder, google)

  // A request to any other address would fail the test by itself.
  const secrets = ['SECRET', 'diary', 'lonely', 'holiday', sha256(DIARY), sha256(UNIQUE)]
  let toApp = 0
  for (const request of requests) {
    const url = decodeURIComponent(request.url())
    const sent = `${url} ${request.postData() ?? ''} ${JSON.stringify(request.headers())}`
    for (const secret of secrets) expect(sent).not.toContain(secret)
    if (url.startsWith(baseURL ?? '-')) {
      toApp += 1
      // The app is only a set of files. Nothing is ever sent to where it comes from.
      expect(request.method()).toBe('GET')
      expect(sent).not.toContain('fake-token')
    }
    // A token belongs into a header for Google's own interface, never into an address.
    expect(url).not.toContain('fake-token')
    if (request.headers().authorization) {
      expect(url).toMatch(/^https:\/\/www\.googleapis\.com\/drive\/v3\//)
    }
  }
  expect(toApp).toBeGreaterThan(0)
})

test('reads Drive with the read-only token of the right account, and never a content', async ({
  app,
  folder,
  google,
}) => {
  await useEverything(app, folder, google)
  expect(new Set(google.requests.map(({ accountId }) => accountId))).toEqual(new Set([anna.id]))
  const changes = google.requests.filter(({ method }) => method !== 'GET')
  expect(changes).toHaveLength(1)
  expect(changes[0]).toMatchObject({ method: 'PATCH', path: 'files/i2', mayChange: true })
  // The wide permission is used for the file that goes and the one that stays, and for nothing else.
  const paths = google.requests.filter(({ mayChange }) => mayChange).map(({ path }) => path)
  expect(new Set(paths)).toEqual(new Set(['about', 'files/i1', 'files/i2']))
})

test('saves no token, no content, and no name of a file that has no copy', async ({
  app,
  folder,
  google,
  page,
}) => {
  const messages: string[] = []
  page.on('console', (message) => messages.push(message.text()))
  await useEverything(app, folder, google)
  const stored = await readStoredData(page)
  const text = JSON.stringify(stored)
  for (const secret of ['fake-token', 'SECRET', 'lonely', sha256(UNIQUE), 'Bearer']) {
    expect(text, secret).not.toContain(secret)
    expect(messages.join('\n'), secret).not.toContain(secret)
  }
  expect(stored.localStorage).toEqual({ 'cipherspan-welcome-seen': '1' })
  expect(Object.values(stored.sessionStorage).join()).not.toContain('google')
  expect(stored.cookies).toBe('')
  expect(stored.caches).toEqual([])

  // Pictures are remembered by a few numbers, without a name.
  const similar = JSON.stringify(stored.databases[`cipherspan-similar/google:${anna.id}`])
  expect(similar).toContain('perceptualHash')
  expect(similar).toContain('keep-both')
  expect(similar).not.toContain('holiday')
})

test('saves everything under its owner, and clears it on request', async ({
  app,
  folder,
  google,
  page,
}) => {
  await useEverything(app, folder, google)
  const owner = `google:${anna.id}`
  const stored = await readStoredData(page)
  const names = Object.keys(stored.databases)
  expect(new Set(names)).toEqual(
    new Set(
      ['cipherspan', 'cipherspan-cross', 'cipherspan-drive', 'cipherspan-similar'].map(
        (name) => `${name}/${owner}`,
      ),
    ),
  )
  const records = listRecords(stored, owner)
  expect(records.length).toBeGreaterThan(5)
  for (const record of records) expect(record.ownerId).toBe(owner)

  await app.goTo('Duplicates')
  await app.openDetails('More options')
  await page.getByRole('button', { name: 'Delete What Is Saved' }).click()
  await page.getByRole('button', { name: 'Confirm Delete What Is Saved' }).click()
  await app.goTo('Activity')
  for (const place of ['Deleted from this computer', 'Moved to Google Drive Trash'] as const) {
    const entry = app.history(place)
    await entry.getByRole('button', { name: 'Delete Entry' }).click()
    await entry.getByRole('button', { name: 'Confirm Delete Entry' }).click()
    await expect(entry).toHaveCount(0)
  }
  await expect
    .poll(async () => {
      const { databases } = await readStoredData(page)
      const left = (name: string, store: string) => databases[`${name}/${owner}`]?.[store]?.length
      return [
        left('cipherspan', 'cleanup-sessions'),
        left('cipherspan', 'cleanup-files'),
        left('cipherspan-drive', 'cleanup-sessions'),
        left('cipherspan-drive', 'cleanup-files'),
        left('cipherspan-similar', 'image-fingerprints'),
        left('cipherspan-similar', 'pair-decisions'),
      ]
    })
    .toEqual([0, 0, 0, 0, 0, 0])
})

test('keeps the records of two accounts in separate places', async ({
  app,
  folder,
  google,
  page,
}) => {
  await useEverything(app, folder, google)
  const before = listRecords(await readStoredData(page), `google:${anna.id}`)
  google.setDrive([], ben)
  await app.signOut(anna.email)
  google.account = ben
  await app.signInHere(ben.email)
  await folder.write({ 'x.txt': 'The same for Ben', 'y.txt': 'The same for Ben' })
  await app.checkFolder('1 duplicate and 1 similar files found')
  await app.goTo('Review Files')
  await app.expand(page.getByRole('article'))
  await app.copyChoice('x.txt', 'Keep').click()

  const own = () => readStoredData(page).then((stored) => listRecords(stored, `google:${ben.id}`))
  await expect.poll(async () => (await own()).length).toBeGreaterThan(0)
  for (const record of await own()) {
    expect(record.ownerId).toBe(`google:${ben.id}`)
    expect(JSON.stringify(record)).not.toContain('diary')
  }
  // Not one record of Anna was added, changed or removed.
  expect(listRecords(await readStoredData(page), `google:${anna.id}`)).toEqual(before)
})
