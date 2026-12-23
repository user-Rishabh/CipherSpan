import type { Evidence } from '@/types'

/**
 * The points are chosen so that one category can make a difference of at most
 * three. High confidence needs more than that, so it always takes agreement
 * between at least two independent kinds of evidence.
 */
interface NameRule {
  points: number
  description: string
  matches: (name: string, stem: string) => boolean
}

const COPY_PATTERNS = [
  // "trip (1)". Longer numbers such as "(2024)" are usually part of the title.
  /\(\d{1,2}\)$/,
  // "trip - Copy", "trip_copy2", "trip copy (3)"
  /(^|[\s_-])copy[\s_-]*(\d{1,2}|\(\d{1,2}\))?$/i,
  // "Copy of trip", "Copy (2) of trip"
  /^copy\s*(\(\d{1,2}\)\s*)?of\s/i,
  /conflicted copy/i,
]

const GENERIC_PATTERNS = [
  // "IMG_1234", "scan 3", "document", "20240101_1200"
  /^(img|dsc|dscn|pxl|vid|mov|image|photo|video|scan|screenshot|document|file|data|download|untitled|unnamed)?[\s_-]*[\d\s_-]*$/i,
  /^new\s.*\b(document|file|image|worksheet|presentation)\b/i,
  // Hexadecimal and UUID-like names
  /^(?=.*\d)[0-9a-f-]{16,}$/i,
]

const NAME_RULES: readonly NameRule[] = [
  {
    points: -3,
    description: 'The file type marks it as a backup or temporary file',
    matches: (name) => /(^~\$|\.(bak|backup|old|orig|tmp|temp|part|crdownload)$)/i.test(name),
  },
  {
    points: -3,
    description: 'The name looks like a copy',
    // "a (1).tar.gz" has two extensions, so look behind both.
    matches: (_, stem) =>
      [stem, removeExtension(stem)].some((text) =>
        COPY_PATTERNS.some((pattern) => pattern.test(text)),
      ),
  },
  {
    points: -1,
    description: 'The name says little about the content',
    matches: (_, stem) => GENERIC_PATTERNS.some((pattern) => pattern.test(stem)),
  },
]

interface FolderRule {
  points: number
  describe: (folder: string) => string
  matches: RegExp
}

const FOLDER_RULES: readonly FolderRule[] = [
  {
    points: -2,
    describe: (folder) => `It is in a trash folder, "${folder}"`,
    matches: /^(\.?trash(es|-\d+)?|\$?recycle[ .]?bin|recycled|deleted( files| items)?)$/i,
  },
  {
    points: -2,
    describe: (folder) => `It is in a download or temporary folder, "${folder}"`,
    matches: /^(downloads?|temp|tmp|\.?cache|temporary( files)?)$/i,
  },
  {
    points: -2,
    describe: (folder) => `It is in a backup folder, "${folder}"`,
    matches: /(back[\s_-]?ups?|^bak$|^old$|^old[\s_-](files|versions?)$|(^|[\s_-])copy$|^copy of )/i,
  },
  {
    points: -1,
    describe: (folder) => `It is in an archive folder, "${folder}"`,
    matches: /(^|[^a-z])archived?s?([^a-z]|$)/i,
  },
]

/** Places where files are often dropped without sorting. They count neither way. */
const UNSORTED_FOLDER = /^(desktop|new folder( \(\d+\))?|untitled folder( \d+)?|misc|stuff|unsorted)$/i

/** The strongest name rule that applies. Rules do not add up, which keeps scores readable. */
export function assessName(name: string): Evidence | null {
  const stem = removeExtension(name)
  const rule = NAME_RULES.find(({ matches }) => matches(name, stem))
  return rule
    ? { category: 'name', points: rule.points, description: rule.description }
    : null
}

/** Judges the whole path: a tidy subfolder of a backup is still a backup. */
export function assessLocation(relativePath: string): Evidence | null {
  const folders = relativePath.split('/').slice(0, -1)
  for (const { matches, points, describe } of FOLDER_RULES) {
    const folder = folders.find((name) => matches.test(name))
    if (folder !== undefined) {
      return { category: 'location', points, description: describe(folder) }
    }
  }

  const named = folders.filter((name) => !UNSORTED_FOLDER.test(name))
  if (named.length === 0) return null
  return {
    category: 'location',
    points: 1,
    description: `It is in a named folder, "${named.join('/')}"`,
  }
}

function removeExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot).trimEnd() : name
}
