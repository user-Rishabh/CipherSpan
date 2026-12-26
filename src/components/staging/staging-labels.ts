import type { StagingIssue } from '@/core/staging/staging-validator'
import type { StagingStatus } from '@/types'

export const STATUS_LABELS: Record<StagingStatus, string> = {
  unreviewed: 'Not reviewed',
  'under-review': 'Choose a copy',
  ready: 'Copy chosen',
  staged: 'On removal list',
  excluded: 'Keeping all',
  'needs-attention': 'Needs attention',
}

export const ISSUE_MESSAGES: Record<StagingIssue, string> = {
  'too-few-files': 'There is only one file here, so there is nothing to remove.',
  'repeated-file': 'The same file is listed twice here. Find duplicate files again.',
  'incomplete-hash': "Some of these files weren't fully checked. Find duplicate files again.",
  'content-mismatch': "These files aren't all the same. Find duplicate files again.",
  'contradictory-hashes':
    "CipherSpan isn't sure that these files are the same, so none of them can be removed. Check all files again on My Computer.",
  'group-changed':
    'The files in this group changed since you reviewed it. Check them and choose the copy to keep again.',
  'no-retained-file': 'Select “Keep This File” on the copy you want to keep.',
  'retained-file-missing': 'The copy you chose to keep is no longer in this group. Choose another.',
  'retained-file-excluded': "Your choice for this copy isn't clear. Choose the copy to keep again.",
  'no-candidates':
    'You are keeping every copy, so nothing would be removed. Tick “Remove” on a copy, or select “Keep All Copies”.',
}
