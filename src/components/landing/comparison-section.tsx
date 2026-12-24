import { cn } from '@/lib/utils'

interface ExampleFile {
  name: string
  location: string
  /** Shortened for display. */
  fingerprint: string
}

const SAME: readonly [ExampleFile, ExampleFile] = [
  {
    name: 'Lisbon trip.mp4',
    location: 'Videos',
    fingerprint: '9f2c 41d8 … 7be0',
  },
  {
    name: 'VID_0042 (1).mp4',
    location: 'Downloads',
    fingerprint: '9f2c 41d8 … 7be0',
  },
]
const DIFFERENT: readonly [ExampleFile, ExampleFile] = [
  {
    name: 'Contract.pdf',
    location: 'Documents',
    fingerprint: '03aa e61f … 52c9',
  },
  {
    name: 'Contract.pdf',
    location: 'Google Drive',
    fingerprint: 'c871 0b9d … e4f6',
  },
]

function Comparison({
  files,
  isSame,
  caption,
}: {
  files: readonly ExampleFile[]
  isSame: boolean
  caption: string
}) {
  return (
    <figure className="rounded-xl border bg-card p-6 shadow-sheet sm:p-8">
      <div className="relative space-y-3 pl-6">
        <span
          className={cn(
            'absolute top-8 bottom-8 left-0 w-4 rounded-l-md border-y-2 border-l-2',
            isSame ? 'border-primary' : 'border-dashed border-input',
          )}
          aria-hidden
        />
        {files.map(({ name, location, fingerprint }) => (
          <div key={location} className="rounded-lg border px-4 py-3">
            <p className="font-medium">{name}</p>
            <p className="mt-0.5 flex flex-wrap justify-between gap-x-4 text-sm text-muted-foreground">
              {location}
              <span className={cn('font-mono', isSame && 'text-primary-strong')}>
                {fingerprint}
              </span>
            </p>
          </div>
        ))}
      </div>
      <figcaption className="mt-5 leading-relaxed">{caption}</figcaption>
    </figure>
  )
}

export function ComparisonSection() {
  return (
    <section id="comparison" className="scroll-mt-20 border-t bg-card/60">
      <div className="mx-auto max-w-[76rem] px-4 py-20 sm:px-8 lg:py-28">
        <h2 className="max-w-2xl text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
          Compared by content, not by name
        </h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
          Every file gets a SHA-256 or MD5 fingerprint of its complete content. Files are duplicates
          only when size and fingerprint both match.
        </p>
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <Comparison
            files={SAME}
            isSame
            caption="Different names and folders, but one fingerprint. These are the same file."
          />
          <Comparison
            files={DIFFERENT}
            isSame={false}
            caption="The same name, but different fingerprints. Both are left alone."
          />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">Example files.</p>
      </div>
    </section>
  )
}
