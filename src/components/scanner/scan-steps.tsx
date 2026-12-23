const STEPS = [
  {
    title: 'Read',
    description: 'CipherSpan lists the files in the folder you choose.',
  },
  {
    title: 'Compare',
    description:
      'Each file gets a fingerprint on your device. Matching fingerprints mean identical content.',
  },
  {
    title: 'Review',
    description: 'You see each set of duplicates and decide which copy to keep.',
  },
] as const

export function ScanSteps() {
  return (
    <section aria-labelledby="steps-heading">
      <h2 id="steps-heading" className="font-semibold">
        How CipherSpan finds duplicates
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        This version lists files and calculates their fingerprints. Matching and reviewing aren't available yet.
      </p>
      <ol className="mt-5 grid gap-6 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3 text-sm">
            <span className="w-3 shrink-0 font-semibold text-primary tabular-nums">
              {index + 1}
            </span>
            <div>
              <h3 className="font-medium">{step.title}</h3>
              <p className="mt-1 leading-relaxed text-muted-foreground">{step.description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
