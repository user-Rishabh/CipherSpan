import { TechnicalDetails } from '@/components/ui/technical-details'
import { cn } from '@/lib/utils'

interface ExampleFile {
  name: string
  location: string
  /** The first bytes, as they are usually written. */
  fingerprint: string
}

const SAME: readonly [ExampleFile, ExampleFile] = [
  {
    name: 'Lisbon trip.mp4',
    location: 'Videos',
    fingerprint: '9f 2c 41 d8 7b e0 15 a3',
  },
  {
    name: 'VID_0042 (1).mp4',
    location: 'Downloads',
    fingerprint: '9f 2c 41 d8 7b e0 15 a3',
  },
]
const DIFFERENT: readonly [ExampleFile, ExampleFile] = [
  {
    name: 'Contract.pdf',
    location: 'Documents',
    fingerprint: '03 aa e6 1f 52 c9 d4 70',
  },
  {
    name: 'Contract.pdf',
    location: 'Google Drive',
    fingerprint: 'c8 71 0b 9d e4 f6 2a 88',
  },
]

/** The start of a fingerprint as a row of keys. They light up when both files have the same. */
function Fingerprint({ value, isLit }: { value: string; isLit: boolean }) {
  return (
    <p className="mt-3 grid grid-cols-8 gap-1 sm:gap-1.5">
      {value.split(' ').map((byte, index) => (
        <span
          key={index}
          className={cn(
            'flex h-9 items-center justify-center rounded-sm border font-mono text-[0.8125rem] shadow-[inset_0_1px_0_rgb(255_255_255/0.08),inset_0_-2px_0_rgb(0_0_0/0.45)] sm:h-11 sm:text-sm',
            isLit
              ? 'border-primary/45 bg-primary/14 text-primary-strong'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {byte}
        </span>
      ))}
    </p>
  )
}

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
    <figure
      className={cn(
        'edge-light flex flex-col rounded-xl border bg-card p-5 sm:p-8',
        isSame && 'border-primary/25',
      )}
    >
      <div className="space-y-7">
        {files.map(({ name, location, fingerprint }) => (
          <div key={location}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-medium">{name}</span>
              <span className="text-sm text-muted-foreground">{location}</span>
            </p>
            <Fingerprint value={fingerprint} isLit={isSame} />
          </div>
        ))}
      </div>
      <figcaption className="mt-8 border-t pt-5 leading-relaxed text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  )
}

export function ComparisonSection() {
  return (
    <section id="comparison" className="scroll-mt-20 border-t">
      <div className="mx-auto max-w-[76rem] px-4 py-20 sm:px-8 lg:py-28">
        <h2 className="max-w-2xl text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
          Compared by what is inside, not by name
        </h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
          CipherSpan turns everything inside a file into a short code, like a fingerprint. Two files
          are duplicates only if their codes are the same.
        </p>
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <Comparison
            files={SAME}
            isSame
            caption="Different names and folders, but the same inside. These are duplicates."
          />
          <Comparison
            files={DIFFERENT}
            isSame={false}
            caption="The same name, but different inside. Both are left alone."
          />
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          Example files, with the start of each code.
        </p>
        <TechnicalDetails className="mt-4 max-w-2xl">
          <p className="leading-relaxed text-muted-foreground">
            For files on your computer, the browser calculates SHA-256 and MD5 of the full contents.
            For Google Drive, the values come from Google. A match needs the same size and the same
            value of the same kind.
          </p>
        </TechnicalDetails>
      </div>
    </section>
  )
}
