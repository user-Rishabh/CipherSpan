interface Issue {
  key: string
  path: string
  reason: string
}

interface IssueListProps {
  title: string
  issues: readonly Issue[]
  /** Exact number of issues, which can be higher than the number listed. */
  total: number
}

/** Collapsed list of files or folders with a reason for each. */
export function IssueList({ title, issues, total }: IssueListProps) {
  return (
    <details className="border-t">
      <summary className="cursor-pointer rounded-b-lg px-5 py-4 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/40">
        {title}
      </summary>
      <div className="max-h-72 overflow-y-auto px-5 pb-4">
        <ul className="divide-y text-sm">
          {issues.map(({ key, path, reason }) => (
            <li key={key} className="flex flex-wrap justify-between gap-x-6 py-2">
              <span className="min-w-0 break-all">{path}</span>
              <span className="text-muted-foreground">{reason}</span>
            </li>
          ))}
        </ul>
        {total > issues.length && (
          <p className="pt-3 text-sm text-muted-foreground">
            Only the first {issues.length} are listed.
          </p>
        )}
      </div>
    </details>
  )
}
