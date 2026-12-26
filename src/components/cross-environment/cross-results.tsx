import { CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { CrossGroupCard } from '@/components/cross-environment/cross-group-card'
import { CrossUnverifiedFiles } from '@/components/cross-environment/cross-unverified-files'
import { SyncNotice } from '@/components/cross-environment/sync-notice'
import { DuplicateGroups } from '@/components/duplicates/duplicate-groups'
import { StatList } from '@/components/scanner/stat-list'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DetailList, TechnicalDetails } from '@/components/ui/technical-details'
import { EmptyState } from '@/components/ui/empty-state'
import type { CrossMatchResult, GroupPlacement } from '@/core/cross-environment/cross-matcher'
import type { CrossMatches } from '@/hooks/use-cross-matches'
import { formatBytes, formatCount } from '@/lib/format'
import { ROUTES } from '@/lib/routes'
import { cn } from '@/lib/utils'

type Category = GroupPlacement | 'unverified'

const CATEGORIES: Record<Category, { label: string; description: string; empty: string }> = {
  both: {
    label: 'In both places',
    description: 'You have at least one copy on this computer and one in Google Drive.',
    empty: 'No file on this computer has an exact copy in Google Drive.',
  },
  'local-only': {
    label: 'Only on this computer',
    description:
      'These duplicates have no confirmed copy in Google Drive. Review them in Review Files.',
    empty: 'There are no duplicates that are only on this computer.',
  },
  'drive-only': {
    label: 'Only in Google Drive',
    description:
      'These duplicates have no confirmed copy on this computer. Review them in Review Files.',
    empty: 'There are no duplicates that are only in Google Drive.',
  },
  unverified: {
    label: 'Match not confirmed',
    description:
      "These files have the same size as a file in the other place, but CipherSpan can't tell if they are the same inside. They are not called duplicates and can't be removed here.",
    empty: 'Every file with a possible match could be checked.',
  },
}

interface CrossResultsProps {
  result: CrossMatchResult
  matches: CrossMatches
}

export function CrossResults({ result, matches }: CrossResultsProps) {
  const [category, setCategory] = useState<Category>('both')
  const { rootName, local, drive, reading, unknownDriveFiles, isLocked } = matches
  const { totals, groups, unverified } = result
  const unread = unverified.filter(({ reason }) => reason === 'not-hashed').length
  const failed = unverified.filter(({ reason }) => reason === 'hash-failed').length
  const { label, description, empty } = CATEGORIES[category]
  const getCount = (name: Category) =>
    name === 'unverified' ? unverified.length : groups[name].length

  return (
    <>
      <Card className="p-5">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
          <h2 role="status" className="flex items-center gap-2.5 font-semibold">
            <CircleCheck className="size-5 text-success" aria-hidden />
            {totals.groupCount === 0
              ? 'No file is in both places'
              : `${formatCount(totals.groupCount)} ${totals.groupCount === 1 ? 'file is' : 'files are'} in both places`}
          </h2>
          {totals.groupCount > 0 && (
            <Button asChild>
              <Link to={ROUTES.crossStaging}>Review Files</Link>
            </Button>
          )}
        </div>
        {(local.isPartial || drive.isPartial) && (
          <p role="note" className="mt-2 text-sm text-destructive">
            {local.isPartial && drive.isPartial
              ? 'Both scans are incomplete'
              : `The scan of ${local.isPartial ? 'your folder' : 'Google Drive'} is incomplete`}
            , so there may be more matches.
          </p>
        )}
        {unread > 0 && (
          <div role="note" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <p>
              {formatCount(unread)} {unread === 1 ? 'file' : 'files'} on this computer could have a
              copy in Google Drive, but {unread === 1 ? "wasn't" : "weren't"} read.{' '}
              {reading.failureMessage}
            </p>
            <Button variant="outline" disabled={isLocked} onClick={matches.match}>
              Read And Compare
            </Button>
          </div>
        )}
        {failed > 0 && (
          <p role="note" className="mt-2 text-sm text-muted-foreground">
            {formatCount(failed)} {failed === 1 ? 'file' : 'files'} with a possible copy in Google
            Drive couldn't be read. You find {failed === 1 ? 'it' : 'them'} under “Match not
            confirmed”, with the reason.
          </p>
        )}
        {unknownDriveFiles > 0 && (
          <p role="note" className="mt-2 text-sm text-muted-foreground">
            Google gives no size for {formatCount(unknownDriveFiles)} Drive{' '}
            {unknownDriveFiles === 1 ? 'file' : 'files'}, so CipherSpan can't tell if you have{' '}
            {unknownDriveFiles === 1 ? 'it' : 'them'} here too.
          </p>
        )}
        {matches.trashedCount > 0 && (
          <div role="note" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <p>
              {formatCount(matches.trashedCount)}{' '}
              {matches.trashedCount === 1 ? 'Drive copy was' : 'Drive copies were'} moved to Trash
              since this comparison.
            </p>
            <Button variant="outline" disabled={isLocked} onClick={matches.match}>
              Compare Again
            </Button>
          </div>
        )}
        <div className="mt-5">
          <StatList
            stats={[
              { label: 'Space you could free up', value: formatBytes(totals.recoverableBytes) },
              { label: 'Copies on this computer', value: formatCount(totals.localCopies) },
              { label: 'Copies in Google Drive', value: formatCount(totals.driveCopies) },
            ]}
          />
        </div>
        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
          That is the space you save if you keep one copy in total, on this computer or in Google
          Drive. Nothing has been removed.
        </p>
        <TechnicalDetails label="Scan details" className="mt-4">
          <DetailList
            items={[
              [
                'Files on this computer without a Drive copy',
                formatCount(totals.localWithoutDriveCopy),
              ],
              ['Drive files without a copy here', formatCount(totals.driveWithoutLocalCopy)],
              ['Match not confirmed', formatCount(unverified.length)],
              [
                'Google documents, shortcuts and files without a size',
                formatCount(totals.unsupportedFiles),
              ],
            ]}
          />
        </TechnicalDetails>
        {totals.groupCount > 0 && (
          <div className="mt-5 border-t pt-5">
            <SyncNotice />
          </div>
        )}
      </Card>

      <div>
        <div
          role="group"
          aria-label="Kind of match"
          className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4"
        >
          {(Object.keys(CATEGORIES) as Category[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === category}
              onClick={() => setCategory(name)}
              className={cn(
                'px-5 py-3.5 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset',
                name === category
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span className="block font-medium">{CATEGORIES[name].label}</span>
              <span className="mt-0.5 block tabular-nums">
                {formatCount(getCount(name))} {name === 'unverified' ? 'file' : 'group'}
                {getCount(name) === 1 ? '' : 's'}
              </span>
            </button>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {description}
          {getCount(category) > 0 && category === 'local-only' && (
            <PageLink to={ROUTES.smartReview}>Open Review Files</PageLink>
          )}
          {getCount(category) > 0 && category === 'drive-only' && (
            <PageLink to={ROUTES.smartReview}>Open Review Files</PageLink>
          )}
        </p>
      </div>

      {getCount(category) === 0 ? (
        <Card>
          <EmptyState icon={CircleCheck} title={`${label}: none`} description={empty} />
        </Card>
      ) : category === 'unverified' ? (
        <CrossUnverifiedFiles unverified={unverified} rootName={rootName} />
      ) : (
        <DuplicateGroups
          key={category}
          groups={groups[category]}
          rootName={rootName}
          renderGroup={(group) => <CrossGroupCard group={group} rootName={rootName} />}
        />
      )}
    </>
  )
}

function PageLink({ to, children }: { to: string; children: string }) {
  return (
    <>
      {' '}
      <Link
        to={to}
        className="rounded-sm font-medium text-primary-strong underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/40"
      >
        {children}
      </Link>
    </>
  )
}
