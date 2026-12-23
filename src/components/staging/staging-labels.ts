import type { StagingIssue } from '@/core/staging/staging-validator'
import type { StagingStatus } from '@/types'

export const STATUS_LABELS: Record<StagingStatus, string> = {
  unreviewed: 'Unreviewed',
  'under-review': 'Under review',
  ready: 'Ready for staging',
  staged: 'Staged',
  excluded: 'Excluded',
  'needs-attention': 'Needs attention',
}

export const ISSUE_MESSAGES: Record<StagingIssue, string> = {
  'too-few-files': 'This group has fewer than two files, so there is nothing to clean up.',
  'repeated-file': 'The same file is listed twice in this group. Find duplicates again.',
  'incomplete-hash':
    'Some files have no complete hash. Calculate the file hashes and find duplicates again.',
  'content-mismatch': "These files don't all have the same content. Find duplicates again.",
  'contradictory-hashes':
    'The hashes of these files contradict each other. Calculate all hashes and find duplicates again.',
  'group-changed':
    'The files in this group changed since you reviewed it. Check them and choose the copy to keep again.',
  'no-retained-file': 'Choose the copy to keep.',
  'retained-file-missing': 'The copy you chose to keep is no longer in this group. Choose another.',
  'retained-file-excluded': 'The copy you chose to keep is also excluded. Choose it again.',
  'no-candidates':
    'Every other copy is excluded, so nothing would be removed. Include a copy, or exclude the whole group.',
}
