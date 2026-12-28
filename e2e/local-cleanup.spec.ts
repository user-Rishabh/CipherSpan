import type { App } from './fixtures/app.ts'
import type { TestFolder } from './fixtures/test-folder.ts'
import { expect, test } from './fixtures/test.ts'

const REPORT = 'The same report, word for word.'
/** As long as the report, but with other words. */
const LETTER = 'A letter with the same length!!'
const KEPT = 'Work/report.txt'
const COPY = 'Backup/report copy.txt'
const SECOND = 'Downloads/report (1).txt'
const OTHERS = { 'Work/notes.txt': 'Only once', 'Work/letter.txt': LETTER }

/** Checks a folder with one or two extra copies, and selects them. Nothing is confirmed yet. */
async function select(app: App, folder: TestFolder, copies = [COPY]): Promise<void> {
  await app.openAsGuest()
  await folder.write({ [KEPT]: REPORT, ...OTHERS })
  await folder.write(Object.fromEntries(copies.map((path) => [path, REPORT])))
  await app.checkFolder(
    `${copies.length} duplicate ${copies.length === 1 ? 'file' : 'files'} found`,
  )
  await app.goTo('Review Files')
  await app.reviewTick('report.txt').check()
  await app.continueToRemoval()
}

const paths = (...more: string[]) => [...Object.keys(OTHERS), ...more].toSorted()

/** Activity says the same as the report, and doesn't make more of it. */
async function expectHistory(app: App, status: string, summary: string): Promise<void> {
  await app.goTo('Activity')
  const history = app.history('Deleted from this computer')
  await expect(history).toContainText(status)
  await expect(history).toContainText(summary)
  await expect(app.history('Moved to Google Drive Trash')).toHaveCount(0)
}

test('deletes the selected copy, and nothing else', async ({ app, folder, page }) => {
  await select(app, folder)
  await page.getByRole('button', { name: 'Delete 1 File' }).click()
  const dialog = page.getByRole('dialog')
  await expect(app.lines('Files to delete')).toHaveCount(1)
  await expect(app.lines('Files to delete')).toContainText(`Test Folder/${COPY}`)
  await expect(app.lines('Files to delete')).toContainText(`keeping ${KEPT}`)
  await expect(dialog.getByRole('button', { name: 'Delete 1 File' })).toBeDisabled()

  // Leaving the window deletes nothing, and the tick doesn't stay for the next time.
  await dialog.getByRole('checkbox').check()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await folder.list()).toEqual(paths(KEPT, COPY))
  await page.getByRole('button', { name: 'Delete 1 File' }).click()
  await expect(dialog.getByRole('checkbox')).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  await app.confirmDeletion('1 File')
  await expect(app.outcome('Duplicates removed')).toBeVisible()
  await expect(app.detail('Files deleted')).toHaveText('1')
  await expect(app.detail('Space freed')).toHaveText('31 bytes')
  await expect(app.result(COPY)).toContainText(`you kept ${KEPT}`)
  await expect(app.result(COPY)).toContainText('Deleted')
  expect(await folder.list()).toEqual(paths(KEPT))

  await expectHistory(app, 'Finished', '1 deleted, 31 bytes freed')
  await expect(app.history('Deleted from this computer')).not.toContainText('not deleted')
  // What is gone is not offered again.
  await app.goTo('Review Files')
  await expect(page.getByText('Nothing left to remove')).toBeVisible()
})

test('keeps the copy that the user chose instead of the suggested one', async ({ app, folder }) => {
  await select(app, folder, [COPY, SECOND])
  await app.goTo('Review Files')
  await app.expand(app.reviewCard('report.txt'))
  await app.copyChoice(SECOND, 'Keep').click()
  await app.copyChoice(KEPT, 'Remove').click()
  await app.continueToRemoval()
  await app.confirmDeletion('2 Files')
  await expect(app.outcome('Duplicates removed')).toBeVisible()
  expect(await folder.list()).toEqual(paths(SECOND))
})

test('leaves a copy alone that was not selected', async ({ app, folder, page }) => {
  await select(app, folder, [COPY, SECOND])
  await page.getByRole('button', { name: "Don't remove report (1).txt" }).click()
  await app.confirmDeletion('1 File')
  await expect(app.outcome('Duplicates removed')).toBeVisible()
  expect(await folder.list()).toEqual(paths(KEPT, SECOND))
})

test.describe('checks again right before it deletes', () => {
  interface Change {
    title: string
    change: (folder: TestFolder) => Promise<void>
    reason: string
    /** Files that are left. All that were there, unless the test itself removed one. */
    left?: readonly string[]
  }
  const changes: readonly Change[] = [
    {
      title: 'a copy with other content of the same size',
      change: (folder) => folder.write({ [COPY]: LETTER }),
      reason: 'The content changed since the scan.',
    },
    {
      title: 'a copy with another size',
      change: (folder) => folder.write({ [COPY]: `${REPORT} And one more.` }),
      reason: 'The size changed since the scan.',
    },
    {
      title: 'a copy that is gone',
      change: (folder) => folder.remove(COPY),
      reason: 'The file was already moved or deleted.',
      left: [KEPT],
    },
    {
      title: 'a copy that the computer refuses',
      change: (folder) => folder.refuseFromNow('report copy.txt'),
      reason: "The browser wasn't allowed to read the file.",
    },
    {
      title: 'a kept file with other content of the same size',
      change: (folder) => folder.write({ [KEPT]: LETTER }),
      reason: 'The copy to keep changed since the scan.',
    },
    {
      title: 'a kept file that is gone',
      change: (folder) => folder.remove(KEPT),
      reason: 'The copy to keep was moved or deleted.',
      left: [COPY],
    },
    {
      title: 'a kept file that the computer refuses',
      change: (folder) => folder.refuseFromNow('report.txt'),
      reason: "The copy to keep couldn't be read.",
    },
  ]
  for (const { title, change, reason, left = [KEPT, COPY] } of changes) {
    test(`and skips ${title}`, async ({ app, folder }) => {
      await select(app, folder)
      await change(folder)
      await app.confirmDeletion('1 File')
      await expect(app.outcome('Some files were not deleted')).toBeVisible()
      await expect(app.detail('Files deleted')).toHaveText('0')
      await expect(app.detail('Space freed')).toHaveText('0 bytes')
      await expect(app.result(COPY)).toContainText(reason)
      await expect(app.result(COPY)).toContainText('Needs attention')
      expect(await folder.list()).toEqual(paths(...left))
      await expectHistory(app, 'Finished', '0 deleted, 0 bytes freed, 1 not deleted')
    })
  }
})

test.describe('an old selection', () => {
  test('is not used after the user has chosen another copy', async ({ app, folder, page }) => {
    await select(app, folder)
    // Everything is ticked for the first choice, but not confirmed.
    await page.getByRole('button', { name: 'Delete 1 File' }).click()
    await page.getByRole('dialog').getByRole('checkbox').check()
    await page.keyboard.press('Escape')

    await app.goTo('Review Files')
    await app.expand(app.reviewCard('report.txt'))
    await app.copyChoice(COPY, 'Keep').click()
    await app.copyChoice(KEPT, 'Remove').click()
    await app.continueToRemoval()
    await page.getByRole('button', { name: 'Delete 1 File' }).click()
    await expect(app.lines('Files to delete')).toContainText(`Test Folder/${KEPT}`)
    await expect(app.lines('Files to delete')).toContainText(`keeping ${COPY}`)
    await expect(page.getByRole('dialog').getByRole('checkbox')).not.toBeChecked()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await app.confirmDeletion('1 File')
    await expect(app.outcome('Duplicates removed')).toBeVisible()
    expect(await folder.list()).toEqual(paths(COPY))
  })

  test('is not used after a new scan', async ({ app, folder, page }) => {
    await select(app, folder)
    await app.goTo('My Computer')
    await page.getByRole('button', { name: 'Scan Again' }).click()
    await expect(app.checking).toBeVisible()
    await expect(app.title('1 duplicate file found')).toBeVisible()
    await app.goTo('Review Files')
    await expect(app.reviewTick('report.txt')).not.toBeChecked()
    await expect(page.getByRole('link', { name: 'Continue' })).toHaveCount(0)
  })

  test('ends at once if the user keeps the file while others are deleted', async ({
    app,
    folder,
  }) => {
    await select(app, folder, [COPY, SECOND])
    // The kept copy is opened three times for each file.
    await folder.holdAfter('report.txt', 3)
    await app.confirmDeletion('2 Files')
    await folder.untilHeld('report.txt')
    expect(await folder.list()).toEqual(paths(KEPT, SECOND))

    await app.goTo('Review Files')
    await app.expand(app.reviewCard('report.txt'))
    await app.copyChoice(SECOND, 'Keep').click()
    await folder.release('report.txt')
    await app.goTo('Activity')
    const history = app.history('Deleted from this computer')
    await expect(history).toContainText('1 deleted, 31 bytes freed, 1 not deleted')
    await history.locator('summary').filter({ hasText: 'Show files' }).click()
    await expect(app.result(SECOND)).toContainText('Your choices changed after you confirmed')
    expect(await folder.list()).toEqual(paths(KEPT, SECOND))
  })
})

test.describe('a deletion that does not work', () => {
  test('gives a file its name back, and goes on with the others', async ({ app, folder }) => {
    await select(app, folder, [COPY, SECOND])
    await folder.breakChange('report copy.txt', 'remove')
    await app.confirmDeletion('2 Files')
    await expect(app.outcome('Some files were not deleted')).toBeVisible()
    await expect(app.detail('Files deleted')).toHaveText('1')
    await expect(app.result(COPY)).toContainText("The browser couldn't delete the file.")
    await expect(app.result(COPY)).toContainText('Not deleted')
    await expect(app.result(SECOND)).toContainText('Deleted')
    expect(await folder.list()).toEqual(paths(KEPT, COPY))
    await expectHistory(app, 'Finished', '1 deleted, 31 bytes freed, 1 not deleted')
  })

  test('is not reported as a success if the file is still there', async ({ app, folder }) => {
    await select(app, folder)
    await folder.breakChange('report copy.txt', 'remove-unnoticed')
    await app.confirmDeletion('1 File')
    await expect(app.outcome('Some files were not deleted')).toBeVisible()
    await expect(app.detail('Files deleted')).toHaveText('0')
    expect(await folder.list()).toEqual(paths(KEPT, COPY))
    await expectHistory(app, 'Finished', '0 deleted, 0 bytes freed, 1 not deleted')
  })

  test('does not even start if a file is locked', async ({ app, folder }) => {
    await select(app, folder)
    await folder.breakChange('report copy.txt', 'rename')
    await app.confirmDeletion('1 File')
    await expect(app.result(COPY)).toContainText('The file is locked')
    expect(await folder.list()).toEqual(paths(KEPT, COPY))
  })

  test('leaves no entry if the browser may not change the folder', async ({
    app,
    folder,
    page,
  }) => {
    await select(app, folder)
    await folder.denyChanges()
    await app.confirmDeletion('1 File')
    await expect(page.getByRole('alert')).toHaveText(
      'Permission to change this folder was not given, so nothing was deleted.',
    )
    expect(await folder.list()).toEqual(paths(KEPT, COPY))
    await app.goTo('Activity')
    await expect(page.getByText('Nothing removed yet')).toBeVisible()
  })
})

test('stops when the user says so, and says what was not reached', async ({
  app,
  folder,
  page,
}) => {
  await select(app, folder, [COPY, SECOND])
  await folder.holdAfter('report.txt', 3)
  await app.confirmDeletion('2 Files')
  await folder.untilHeld('report.txt')
  await expect(app.outcome('Deleting the files you chose')).toBeVisible()
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(app.outcome('Stopping after the current step')).toBeVisible()
  await folder.release('report.txt')

  await expect(app.outcome('You stopped the removal')).toBeVisible()
  await expect(app.detail('Files deleted')).toHaveText('1')
  await expect(app.detail('Not reached')).toHaveText('1')
  await expect(app.result(SECOND)).toContainText('Not reached')
  expect(await folder.list()).toEqual(paths(KEPT, SECOND))
  await expectHistory(app, 'Stopped by you', '1 deleted, 31 bytes freed, 1 not deleted')
})

test('says that a removal was cut off if the page is closed meanwhile', async ({
  app,
  folder,
  page,
}) => {
  await select(app, folder, [COPY, SECOND])
  await folder.holdAfter('report.txt', 3)
  await app.confirmDeletion('2 Files')
  await folder.untilHeld('report.txt')
  // The browser asks before it closes the page.
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()

  await expect(page.getByText('The last removal was cut off.')).toBeVisible()
  await expectHistory(app, 'Cut off', '1 deleted, 31 bytes freed, 1 not deleted')
  expect(await folder.list()).toEqual(paths(KEPT, SECOND))
})
