import { readdirSync } from 'node:fs'

/**
 * The browser tests in groups that run on their own, and at the same time on GitHub. They take
 * about as long as each other, apart from the first, which is quick to say if anything works.
 */
export const GROUPS = {
  smoke: ['smoke', 'fixtures'],
  scanning: ['local-scan', 'local-coverage', 'selective-reading'],
  drive: ['similar-images', 'connect-drive', 'drive-coverage'],
  cleanup: ['review-files', 'local-cleanup', 'drive-cleanup'],
  accounts: ['accounts', 'sign-in', 'privacy'],
} as const satisfies Record<string, readonly string[]>

/** Without this, a new file that nobody has put into a group would never run. */
export function checkGroups(folder: string): void {
  const listed: readonly string[] = Object.values(GROUPS).flat()
  const found = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.spec.ts'))
    .map((path) => path.slice(0, -'.spec.ts'.length))
  const problems = [
    ...found.filter((name) => !listed.includes(name)).map((name) => `${name} is in no group`),
    ...listed.filter((name) => !found.includes(name)).map((name) => `${name} does not exist`),
    ...listed
      .filter((name, index) => listed.indexOf(name) !== index)
      .map((name) => `${name} is in two groups`),
  ]
  if (problems.length > 0) throw new Error(`e2e/groups.ts: ${problems.join(', ')}`)
}
