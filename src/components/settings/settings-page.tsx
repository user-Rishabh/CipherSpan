import { Download } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/layout/page-header'
import { SourceItem } from '@/components/scanner/source-item'
import { UnownedRecords } from '@/components/settings/unowned-records'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useFileSources } from '@/hooks/use-file-sources'
import { usePwa } from '@/hooks/use-pwa'
import { ROUTES } from '@/lib/routes'

const PRIVACY_COMMITMENTS = [
  {
    title: 'Files on this computer stay on this computer',
    description: 'Your browser reads and compares them here. Their contents are never uploaded.',
  },
  {
    title: 'Your choices and activity are saved in this browser',
    description:
      'This includes file names and locations. You can delete them in Review Files and in Activity. For similar images, only a few numbers about each picture and your choices are saved. You can delete those under Duplicates, in More options.',
  },
  {
    title: 'Separate for each account',
    description:
      'Your choices, activity and downloads belong to your Google account. CipherSpan never shows them to another account. They are not encrypted, so on a shared computer use separate browser or Windows profiles as well.',
  },
  {
    title: 'Google Drive scans can only look',
    description:
      'A scan sees file details, such as names and sizes. It cannot open, change or delete files. Moving duplicates to Trash needs a second permission, which CipherSpan asks for only when you get to that step. Your sign-in ends when you close the page.',
  },
  {
    title: 'Nothing is deleted automatically',
    description:
      'You choose which copies to keep. Files are removed only after you select them and confirm the list. Files deleted from this computer may be gone for good. Google Drive files go to Trash, where you can restore them until Google deletes them after 30 days.',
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
  const { canInstall, isInstalled, isDismissed, installApp, dismissInstall } = usePwa()

  return (
    <>
      <PageHeader
        title="Settings"
        description="Your connections, and how CipherSpan treats your files."
      />
      <div className="mt-8 max-w-3xl space-y-10">
        <SettingsSection id="connections-heading" title="Your files">
          <ul className="divide-y">
            {sources.map((source) => (
              <li key={source.id}>
                <SourceItem source={source} className="p-5" />
              </li>
            ))}
          </ul>
        </SettingsSection>
        <SettingsSection id="privacy-heading" title="Privacy and safety">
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
        {canInstall && !isInstalled && !isDismissed && (
          <SettingsSection id="install-heading" title="Install app">
            <div className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
              <div className="max-w-lg">
                <p className="font-medium text-foreground">Install CipherSpan on this device</p>
                <p className="mt-1 text-muted-foreground">
                  Open CipherSpan in its own window from your desktop or home screen. Local file
                  scanning works in supported browsers; Google Drive requires an internet connection.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" onClick={dismissInstall}>
                  Not now
                </Button>
                <Button onClick={() => void installApp()}>
                  <Download aria-hidden />
                  Install App
                </Button>
              </div>
            </div>
          </SettingsSection>
        )}
        <SettingsSection id="help-heading" title="Help">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
            <p className="text-muted-foreground">
              Read how CipherSpan works, or see the introduction again.
            </p>
            <Button asChild variant="outline">
              <Link to={ROUTES.help}>Open Help</Link>
            </Button>
          </div>
        </SettingsSection>
      </div>
    </>
  )
}
