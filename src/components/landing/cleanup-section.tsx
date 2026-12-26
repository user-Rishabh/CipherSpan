const CHECKS = [
  {
    title: 'Is the copy you keep still there?',
    description: 'It has to be there, unchanged since you chose it.',
  },
  {
    title: 'Is this still the same file?',
    description: 'If it changed since the scan, it is left alone, and CipherSpan tells you.',
  },
  {
    title: 'Did you approve exactly this one?',
    description: 'If you change a choice after confirming, you are asked to confirm again.',
  },
] as const

export function CleanupSection() {
  return (
    <section id="cleanup" className="scroll-mt-20 border-t">
      <div className="mx-auto grid max-w-[76rem] gap-12 px-4 py-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-20 lg:py-28">
        <div>
          <h2 className="text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
            Checked again before anything goes
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty text-muted-foreground">
            Files in Google Drive move to its Trash, where you can restore them for 30 days. Files
            on your computer may be deleted permanently, so CipherSpan asks you to confirm that.
          </p>
        </div>
        <dl className="divide-y border-y">
          {CHECKS.map(({ title, description }) => (
            <div key={title} className="py-6">
              <dt className="text-lg font-semibold">{title}</dt>
              <dd className="mt-1.5 max-w-lg leading-relaxed text-muted-foreground">
                {description}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
