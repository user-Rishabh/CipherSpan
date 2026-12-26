import { Card } from '@/components/ui/card'
import { listSelected } from '@/core/cleanup/cleanup-plan'
import { isSelectable, listSelectedDriveFiles } from '@/core/drive-cleanup/drive-cleanup-plan'
import { useCleanup } from '@/hooks/use-cleanup'
import { useDriveCleanup } from '@/hooks/use-drive-cleanup'
import { formatBytes, formatCount } from '@/lib/format'

interface PlaceSummary {
  label: string
  offered: number
  selected: number
  selectedBytes: number
  kept: number
  /** Files or groups that don't pass the checks, so they can't be selected. */
  blocked: number
}

/** Adds up selected files. The copy that is kept counts once for each group. */
function summarize(items: readonly { group: { id: string; sizeBytes: number } }[]) {
  return {
    selected: items.length,
    selectedBytes: items.reduce((sum, { group }) => sum + group.sizeBytes, 0),
    kept: new Set(items.map(({ group }) => group.id)).size,
  }
}

function useSummaries(): readonly PlaceSummary[] {
  const local = useCleanup()
  const drive = useDriveCleanup()
  const summaries: PlaceSummary[] = []
  if (local.plan) {
    const { groups, unavailableGroups } = local.plan
    summaries.push({
      label: 'My Computer',
      offered: groups.reduce((sum, { candidates }) => sum + candidates.length, 0),
      ...summarize(listSelected(local.plan, local.state.selection)),
      blocked: unavailableGroups,
    })
  }
  if (drive.plan) {
    const candidates = drive.plan.groups.flatMap((group) => group.candidates)
    const offered = candidates.filter(isSelectable).length
    summaries.push({
      label: 'Google Drive',
      offered,
      ...summarize(listSelectedDriveFiles(drive.plan, drive.state.selection)),
      blocked: drive.plan.unavailableGroups + candidates.length - offered,
    })
  }
  return summaries.filter(({ offered, blocked }) => offered + blocked > 0)
}

const CELL = 'px-5 py-3 text-right tabular-nums'

/** Both places side by side, before anything is confirmed. Each is confirmed on its own page. */
export function RemovalOverview() {
  const summaries = useSummaries()
  if (summaries.length === 0) return null
  const totalBytes = summaries.reduce((sum, { selectedBytes }) => sum + selectedBytes, 0)
  const rows: readonly (readonly [string, (place: PlaceSummary) => string])[] = [
    [
      'Files selected for removal',
      ({ selected, offered }) => `${formatCount(selected)} of ${formatCount(offered)}`,
    ],
    ['Copies you keep of them', ({ kept }) => formatCount(kept)],
    ['Space you can free up', ({ selectedBytes }) => formatBytes(selectedBytes)],
    ["Can't be removed safely", ({ blocked }) => formatCount(blocked)],
  ]

  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="px-5 pt-5 pb-2 text-left font-semibold">
          Before you remove anything
        </caption>
        <thead>
          <tr className="border-b text-muted-foreground">
            <td />
            {summaries.map(({ label }) => (
              <th key={label} scope="col" className="px-5 py-2 text-right font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(([label, getValue]) => (
            <tr key={label}>
              <th scope="row" className="px-5 py-3 text-left font-normal text-muted-foreground">
                {label}
              </th>
              {summaries.map((place) => (
                <td key={place.label} className={CELL}>
                  {getValue(place)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t px-5 py-4 text-sm">
        <span className="font-semibold">{formatBytes(totalBytes)} selected in total.</span>{' '}
        <span className="text-muted-foreground">
          You confirm each place separately. Every file is checked once more just before it goes.
        </span>
      </p>
    </Card>
  )
}
