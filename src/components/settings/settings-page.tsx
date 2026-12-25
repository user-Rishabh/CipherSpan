import type { ReactNode } from 'react'

import { PageHeader } from '@/components/layout/page-header'
import { SourceItem } from '@/components/scanner/source-item'
import { UnownedRecords } from '@/components/settings/unowned-records'
import { Card } from '@/components/ui/card'
import { useFileSources } from '@/hooks/use-file-sources'

const PRIVACY_COMMITMENTS = [
  {
    title: 'Processed on your device',
    description: 'File fingerprints are calculated in your browser, not on a server.',
  },
  {
    title: 'Plans and records saved in this browser',
    description:
      'Staging plans and cleanup records, including file names and locations, are saved only in this browser. You can delete them in Staging & Review and in Cleanup History.',
  },
  {
    title: 'Kept apart for each account',
    description:
      'Plans, records and exports belong to the Google account that made them. CipherSpan never shows them to another account. They are not encrypted, so on a shared computer use separate browser or Windows profiles as well.',
  },
  {
    title: 'Google Drive scans are read-only',
    description:
      'CipherSpan can see file details in Google Drive, such as names, sizes and checksums. It cannot open, change or delete the files. Only if you turn on Drive cleanup does it ask Google for permission to manage your files, and it uses that only to move files you approved to the trash. The sign-in is kept in memory and ends when you close the page.',
  },
  {
    title: 'No automatic deletion',
    description:
      'CipherSpan suggests which copy to keep. A file is deleted only after you select it and confirm the list in Cleanup.',
  },
] as const

function SettingsSection({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-semibold">
        {title}
      </h2>
      <Card className="mt-3">{children}</Card>
    </section>
  )
}

export function SettingsPage() {
  const sources = useFileSources()

  return (
    <>
      <PageHeader
        title="Settings"
        description="See your storage connections and how CipherSpan treats your files. There are no options to change in this version."
      />
      <div className="mt-8 max-w-3xl space-y-10">
        <SettingsSection id="connections-heading" title="Connections">
          <ul className="divide-y">
            {sources.map((source) => (
              <li key={source.id}>
                <SourceItem source={source} className="p-5" />
              </li>
            ))}
          </ul>
        </SettingsSection>
        <SettingsSection id="privacy-heading" title="Privacy">
          <dl className="divide-y">
            {PRIVACY_COMMITMENTS.map(({ title, description }) => (
              <div key={title} className="p-5">
                <dt className="font-medium">{title}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
          <UnownedRecords />
        </SettingsSection>
      </div>
    </>
  )
}
