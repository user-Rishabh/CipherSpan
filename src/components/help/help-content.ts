import type { JourneyStepId } from '@/lib/journey'

interface Slide {
  step: JourneyStepId
  title: string
  points: readonly string[]
}

/** The introduction. One short page for each of the four steps. */
export const SLIDES: readonly Slide[] = [
  {
    step: 'connect',
    title: 'Welcome to CipherSpan',
    points: [
      'CipherSpan finds files you have more than once and helps you remove the extra copies.',
      'Start with a folder on this computer, your Google Drive, or both.',
    ],
  },
  {
    step: 'find',
    title: 'It compares what is inside',
    points: [
      "Two files are duplicates only if everything inside them is the same. Names and dates don't matter.",
      "Your computer's files are read on this device. They are never uploaded.",
    ],
  },
  {
    step: 'review',
    title: 'You choose which copy to keep',
    points: [
      'CipherSpan suggests the best copy and tells you why.',
      'The choice is always yours. You can also keep all copies.',
    ],
  },
  {
    step: 'free',
    title: 'Nothing is removed on its own',
    points: [
      'You see a list and confirm it before anything goes.',
      'Files on this computer may be deleted permanently. Google Drive files go to its Trash, where you can restore them for 30 days.',
    ],
  },
]

interface Topic {
  id: string
  step: JourneyStepId | null
  title: string
  points: readonly string[]
}

export const TOPICS: readonly Topic[] = [
  {
    id: 'what',
    step: null,
    title: 'What CipherSpan does',
    points: [
      'It finds files that you have more than once, on this computer and in Google Drive.',
      'It shows how much space the extra copies use, and suggests which copy to keep.',
      'It removes only the copies that you select and confirm.',
    ],
  },
  {
    id: 'computer',
    step: 'connect',
    title: 'Scanning a folder on this computer',
    points: [
      'You pick a folder, and your browser asks if CipherSpan may view it.',
      'CipherSpan looks at the files in it, including those in folders inside it.',
      'This works in Chrome and Edge on a computer. Your files are never uploaded.',
      "Browsers don't let websites open the main Downloads, Documents or Desktop folder. Choose a folder inside it instead.",
    ],
  },
  {
    id: 'drive',
    step: null,
    title: 'Connecting Google Drive',
    points: [
      'You sign in with Google, in a window that belongs to Google. CipherSpan never sees your password.',
      "At first, CipherSpan can only see file details, such as names and sizes. It can't open or change anything.",
      'Moving files to Trash needs a second permission. CipherSpan asks for it only when you get to that step.',
    ],
  },
  {
    id: 'find',
    step: 'find',
    title: 'How duplicates are found',
    points: [
      'CipherSpan first compares the sizes of your files. Files of the same size are then read in full, because only their contents show if they are the same.',
      'A file is not read if no other file has the same size. Pictures are always read, to find similar ones.',
      'If you compare your computer with Google Drive, files that could have a copy there are read then.',
      'Two files with the same name but different contents are not duplicates.',
      "If CipherSpan can't be sure, it says “Match not confirmed”. Those files can't be removed here.",
    ],
  },
  {
    id: 'similar',
    step: null,
    title: 'Similar images',
    points: [
      'Every scan of a folder also finds JPG, PNG and WebP pictures that look alike: resized, saved again, cut or slightly edited. They are under Duplicates with the label “Similar”, or “Maybe similar” if CipherSpan is less sure.',
      'Similar does not mean the same. CipherSpan shows both pictures next to each other and says what is different.',
      'You can compare them and note “Keep Both” or “Not Similar”. They never go to Review Files, because they are not the same file. CipherSpan never removes them.',
      'This happens on your device. CipherSpan saves a few numbers about how each picture looks, but no picture.',
    ],
  },
  {
    id: 'choose',
    step: 'review',
    title: 'Choosing which copy to keep',
    points: [
      'In Review Files, “Select All Extra Copies” ticks every file for which CipherSpan is sure about the best copy. That does not delete anything yet.',
      'You can also tick files one by one.',
      'Open a file to see all its copies, and choose “Keep” or “Remove” for each. One copy always stays.',
    ],
  },
  {
    id: 'remove',
    step: 'free',
    title: 'Removing duplicates',
    points: [
      'After Review Files, select “Continue”. You see the list once more, and confirm it.',
      'Files on this computer are deleted by the browser. They may not go to the Recycle Bin, so you may not get them back.',
      'Google Drive files move to its Trash. You can restore them there until Trash is emptied. Google deletes them after 30 days.',
      'Just before each file goes, CipherSpan checks that the copy you keep is still there and unchanged.',
    ],
  },
]

export const QUESTIONS = [
  {
    question: 'Can CipherSpan delete something without asking me?',
    answer:
      'No. Scanning, comparing and reviewing never change your files. Files are removed only after you select them and confirm the list.',
  },
  {
    question: 'My folder syncs with Google Drive. Is that a problem?',
    answer:
      "It can be. In a synced folder, the file on your computer and the one in Google Drive are the same file. Removing one also removes the other. Don't remove Google Drive copies of files from a synced folder.",
  },
  {
    question: 'Why do I have to sign in again after I reload the page?',
    answer:
      "CipherSpan doesn't store your Google sign-in. This keeps your activity private if someone else uses this browser.",
  },
  {
    question: 'Who can see my activity?',
    answer:
      "Your choices and activity are saved in this browser, separately for each Google account. CipherSpan doesn't show them to other accounts. They are not encrypted, so on a shared computer use separate browser or Windows profiles.",
  },
  {
    question: "Why can't some Google Drive files be compared?",
    answer:
      "Google Docs, Sheets and Slides don't have a fixed file inside that could be compared, and shortcuts only point to another file. CipherSpan lists them but never calls them duplicates.",
  },
] as const
