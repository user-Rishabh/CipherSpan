import { expect, type Locator, type Page } from '@playwright/test'

type Section = 'Home' | 'My Computer' | 'Google Drive' | 'Duplicates' | 'Review Files' | 'Activity'

/**
 * What a user does in CipherSpan, by the words on the screen. A reload ends a session, so tests
 * move around with the menu like a user, not with addresses.
 */
export class App {
  readonly page: Page
  readonly #folderName: string

  constructor(page: Page, folderName: string) {
    this.page = page
    this.#folderName = folderName
  }

  async openAsGuest(): Promise<void> {
    await this.page.goto('/sign-in')
    await this.page.getByRole('button', { name: 'Use Without an Account' }).click()
    await expect(this.page).toHaveURL('/home')
  }

  /** The fake Google answers with the account that it is set to. */
  async signIn(): Promise<void> {
    await this.page.goto('/sign-in')
    await this.page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(this.page).toHaveURL('/home')
  }

  /** Signs in on the page to which the app sends everybody after someone has left. */
  async signInHere(email: string): Promise<void> {
    await expect(this.page).toHaveURL(/\/sign-in/)
    await this.page.getByRole('button', { name: 'Continue with Google' }).click()
    await expect(this.page.getByRole('button', { name: email })).toBeVisible()
  }

  async signOut(email: string): Promise<void> {
    await this.page.getByRole('button', { name: email }).click()
    await this.page.getByRole('menuitem', { name: 'Sign Out' }).click()
  }

  async goTo(section: Section): Promise<void> {
    const menu = this.page.getByRole('link', { name: section, exact: true })
    await menu.first().click()
  }

  /** The heading of the answer after a check, or of any other page. */
  title(text: string): Locator {
    return this.page.getByRole('heading', { level: 1, name: text, exact: true })
  }

  get checking(): Locator {
    return this.title(`Checking ${this.#folderName} for duplicates`)
  }

  /** The step of the loading screen that is going on. */
  get currentStep(): Locator {
    return this.page.locator('li[aria-current="step"]')
  }

  /** Chooses the test folder, without waiting for the answer. */
  async startFolderCheck(): Promise<void> {
    await this.goTo('My Computer')
    await this.page.getByRole('button', { name: /^(Choose a|Check Another) Folder$/ }).click()
  }

  async checkFolder(answer: string): Promise<void> {
    await this.startFolderCheck()
    await expect(this.title(answer)).toBeVisible()
  }

  /** Scans Google Drive for somebody who is signed in. */
  async checkDrive(answer: string): Promise<void> {
    await this.goTo('Google Drive')
    await this.page.getByRole('button', { name: 'Scan Google Drive' }).click()
    await expect(this.title(answer)).toBeVisible()
  }

  /** Starts a scan of Google Drive and stops it once the page says how far it is. */
  async stopDriveScan(progress: string): Promise<void> {
    await this.goTo('Google Drive')
    await this.page.getByRole('button', { name: 'Scan Google Drive' }).click()
    await expect(this.page.getByText(progress)).toBeVisible()
    await this.page.getByRole('button', { name: 'Stop' }).click()
    await expect(this.title('You stopped the scan')).toBeVisible()
  }

  /** Opens the comparison of both places, from the page of all duplicates. */
  async startComparison(): Promise<void> {
    await this.goTo('Duplicates')
    await this.page.getByRole('link', { name: 'Compare Local & Drive' }).click()
    await this.page.getByRole('button', { name: 'Compare Local & Drive' }).click()
  }

  /** The answer of the comparison. */
  comparison(answer: string): Locator {
    return this.page.getByRole('status').filter({ hasText: answer })
  }

  /** All lines of the list of duplicates. */
  get found(): Locator {
    return this.page.getByRole('region', { name: 'Files found' }).getByRole('article')
  }

  /** Lines of one kind of match, by the label that the user sees. */
  foundAs(kind: 'Exact copy' | 'Similar' | 'Maybe similar'): Locator {
    const label = this.page.getByText(kind, { exact: true })
    return this.found.filter({ has: label })
  }

  /** Opens a line of a list. Its files are shown then. */
  async expand(line: Locator): Promise<void> {
    await line.getByRole('button', { expanded: false }).click()
  }

  /** The value next to a name, as in lists of details and numbers. */
  detail(name: string): Locator {
    const term = this.page.locator('dt').getByText(name, { exact: true })
    return this.page.locator('div').filter({ has: term }).locator('> dd')
  }

  async openDetails(label: string | RegExp): Promise<void> {
    await this.page.locator('summary').filter({ hasText: label }).click()
  }

  /** Lists all scanned files, with what is known about the content of each. */
  async showTechnicalList(): Promise<void> {
    await this.openDetails(/^See (all \d+ files|the file)$/)
    await this.page.getByRole('checkbox', { name: 'Show technical details' }).check()
  }

  fileRow(name: string): Locator {
    const cell = this.page.getByRole('cell', { name, exact: true })
    return this.page.getByRole('row').filter({ has: cell })
  }

  /** One file with all its copies, on the page Review Files. */
  reviewCard(name: string): Locator {
    return this.page.getByRole('article').filter({ has: this.reviewTick(name) })
  }

  /** The two buttons for one copy, by its path. The card has to be open. */
  copyChoice(path: string, choice: 'Keep' | 'Remove'): Locator {
    return this.page
      .getByRole('group', { name: `Keep or remove ${path}`, exact: true })
      .getByRole('button', { name: choice })
  }

  /** Goes from Review Files to the files that would be removed. */
  async continueToRemoval(): Promise<void> {
    await this.goTo('Review Files')
    await this.page.getByRole('link', { name: 'Continue' }).click()
    await expect(this.title('Remove Duplicates')).toBeVisible()
  }

  /** The lines of a list, by the name that a screen reader says. */
  lines(list: string): Locator {
    return this.page.getByRole('list', { name: list }).locator('> li')
  }

  /** What became of one file, in a report or in Activity. */
  result(name: string): Locator {
    return this.lines('Results for each file').filter({ hasText: name })
  }

  /** Confirms a removal the way that the window asks for. Count such as `2 Files`. */
  async confirmDeletion(count: string): Promise<void> {
    await this.page.getByRole('button', { name: `Delete ${count}` }).click()
    const dialog = this.page.getByRole('dialog')
    await dialog.getByRole('checkbox', { name: /^I have checked this list/ }).check()
    await dialog.getByRole('button', { name: `Delete ${count}` }).click()
  }

  async confirmTrash(count: string): Promise<void> {
    await this.page.getByRole('button', { name: `Move ${count} to Trash` }).click()
    const dialog = this.page.getByRole('dialog')
    await dialog.getByRole('checkbox', { name: /^I have checked this list/ }).check()
    await dialog.getByRole('button', { name: `Move ${count} to Trash` }).click()
  }

  /** The answer after a removal. */
  outcome(text: string): Locator {
    return this.page.getByRole('main').getByRole('status').filter({ hasText: text })
  }

  /** All that Activity says about removals in one of the places. */
  history(place: 'Deleted from this computer' | 'Moved to Google Drive Trash'): Locator {
    return this.page.getByRole('region', { name: place })
  }

  /** The tick for removing the extra copies of a file, on the page Review Files. */
  reviewTick(name: string): Locator {
    return this.page.getByRole('checkbox', { name: `Remove the extra copies of ${name}` })
  }
}
