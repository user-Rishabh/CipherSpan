import { useStagingContext } from '@/hooks/use-staging'
import type { StagingFile } from '@/types'

interface RetentionSelectorProps {
  groupId: string
  file: StagingFile
  checked: boolean
  disabled: boolean
}

/** One option of the group's "keep this file" choice. Nothing is selected in advance. */
export function RetentionSelector({ groupId, file, checked, disabled }: RetentionSelectorProps) {
  const { staging } = useStagingContext()
  return (
    <label className="flex min-h-9 items-center gap-2 text-sm font-medium whitespace-nowrap has-enabled:cursor-pointer has-disabled:text-muted-foreground">
      <input
        type="radio"
        name={`retain-${groupId}`}
        checked={checked}
        disabled={disabled}
        onChange={() => staging.retain(groupId, file.id)}
        className="size-4 accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
      />
      Keep This File
      <span className="sr-only">{file.relativePath}</span>
    </label>
  )
}
