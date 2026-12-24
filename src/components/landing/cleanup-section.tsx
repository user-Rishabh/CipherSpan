/** The order matters here, so the steps are numbered. */
const STEPS = [
  {
    title: 'Scan',
    description:
      'Choose a folder, or connect Google Drive with permission to read file details only.',
  },
  {
    title: 'Compare',
    description: 'See each group of identical files, and how much space the extra copies use.',
  },
  {
    title: 'Choose',
    description:
      'CipherSpan suggests a master copy from names, folders and dates, and shows its reasons. You decide.',
  },
  {
    title: 'Clean up',
    description:
      'You approve an exact list. Every file is checked again just before it goes, and the copy you keep is checked too.',
  },
] as const

export function CleanupSection() {
  return (
    <section id="cleanup" className="scroll-mt-20 border-t">
      <div className="mx-auto grid max-w-[76rem] gap-12 px-4 py-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:py-28">
        <div>
          <h2 className="text-[2rem] leading-tight font-semibold tracking-[-0.03em] sm:text-[2.5rem]">
            Nothing leaves until you say so
          </h2>
          <p className="mt-4 text-lg leading-relaxed text-pretty text-muted-foreground">
            A suggestion is never an approval. Files in Google Drive go to its trash, where you can
            restore them. Files on your computer are deleted by the browser, so CipherSpan asks you
            to confirm that separately.
          </p>
        </div>
        <ol className="divide-y border-y">
          {STEPS.map(({ title, description }, index) => (
            <li key={title} className="grid grid-cols-[2.5rem_1fr] py-6">
              <span className="text-lg font-semibold text-primary-strong tabular-nums">
                {index + 1}
              </span>
              <div>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 max-w-lg leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
