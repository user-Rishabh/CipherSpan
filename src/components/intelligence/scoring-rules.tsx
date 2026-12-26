import { Card } from '@/components/ui/card'

const RULES = [
  {
    title: 'Name',
    description:
      'Names such as “trip (1)” or “Copy of trip” make a file less suitable, and so do names that say little.',
  },
  {
    title: 'Folder',
    description:
      'A folder with a clear name is a good sign. Download, temporary, backup and archive folders are not.',
  },
  {
    title: 'Date',
    description: 'The oldest file gets a small advantage.',
  },
] as const

export function ScoringRules() {
  return (
    <Card className="p-5">
      <h2 className="font-semibold">How the best copy is chosen</h2>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        The copies are the same inside, so CipherSpan looks at their names, folders and dates. If
        several signs agree, it calls the suggestion strong.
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
