import { Card } from '@/components/ui/card'

const RULES = [
  {
    title: 'Name',
    description:
      'Names such as “trip (1)” or “Copy of trip” count against a file, as do names that say little.',
  },
  {
    title: 'Folder',
    description:
      'A named folder counts for a file. Download, temporary, backup and archive folders count against it.',
  },
  {
    title: 'Date',
    description: 'The file with the earliest modified date gets a small advantage.',
  },
] as const

export function ScoringRules() {
  return (
    <Card className="p-5">
      <h2 className="font-semibold">How a master copy is suggested</h2>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        The files of a group are identical, so only what surrounds them can tell them apart. A clear
        lead over the other copies gives high confidence. No file is chosen for you.
      </p>
      <dl className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-3">
        {RULES.map(({ title, description }) => (
          <div key={title} className="border-t pt-4 text-sm">
            <dt className="font-medium">{title}</dt>
            <dd className="mt-1 leading-relaxed text-muted-foreground">{description}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
