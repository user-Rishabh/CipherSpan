import type { FileSourceKind, StagingDecision, StagingSession } from '@/types'

/** What a plan covers: one side, or the files that exist on both. */
export type PlanSource = FileSourceKind | 'cross'

/** Null removes the decision, which makes the group unreviewed again. */
export type DecisionChange = readonly [groupId: string, decision: StagingDecision | null]

/** Keeps plans between visits. Holds file details and decisions, never file contents. */
export interface StagingStore {
  /** All saved plans, newest first. Unreadable ones are left out. */
  load: () => Promise<readonly StagingSession[]>
  /** Replaces the plan of the same scan, including its decisions. */
  saveSession: (session: StagingSession) => Promise<void>
  saveDecisions: (scanId: string, changes: readonly DecisionChange[]) => Promise<void>
  deleteSession: (scanId: string) => Promise<void>
}

export interface StagingState {
  isLoaded: boolean
  /** The plan being worked on. */
  session: StagingSession | null
  /** Other saved plans that contain decisions. */
  otherSessions: readonly StagingSession[]
  /** False when the browser refused to save, so changes last only until a reload. */
  isPersistent: boolean
}
