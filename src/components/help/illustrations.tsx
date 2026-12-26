import type { ReactNode } from 'react'

import type { JourneyStepId } from '@/lib/journey'
import { cn } from '@/lib/utils'

type Tone = 'same' | 'other' | 'going'

const TONES: Record<Tone, { mark: string; lines: string; border: string }> = {
  same: { mark: 'fill-primary', lines: 'fill-primary/55', border: 'stroke-primary/50' },
  other: { mark: 'fill-input', lines: 'fill-input', border: 'stroke-input' },
  going: {
    mark: 'fill-input',
    lines: 'fill-input/70',
    border: 'stroke-input [stroke-dasharray:4_4]',
  },
}

function Page({ x, y, tone, tilt = 0 }: { x: number; y: number; tone: Tone; tilt?: number }) {
  const { mark, lines, border } = TONES[tone]
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt} 24 31)`}>
      <rect width="48" height="62" rx="6" className={cn('fill-card', border)} strokeWidth="1.5" />
      <rect x="8" y="9" width="12" height="12" rx="3" className={mark} />
      <g className={lines}>
        <rect x="8" y="29" width="32" height="3" rx="1.5" />
        <rect x="8" y="37" width="24" height="3" rx="1.5" />
        <rect x="8" y="45" width="29" height="3" rx="1.5" />
      </g>
    </g>
  )
}

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 320 130" className="h-auto w-full" aria-hidden>
      {children}
    </svg>
  )
}

const line = 'fill-none stroke-primary/60'

/** A folder and a cloud, both leading to one place. */
function Connect() {
  return (
    <Drawing>
      <path
        d="M28 42a7 7 0 0 1 7-7h22l9 10h31a7 7 0 0 1 7 7v38a7 7 0 0 1-7 7H35a7 7 0 0 1-7-7z"
        className="fill-card stroke-primary/60"
        strokeWidth="1.5"
      />
      <path
        d="M236 92a17 17 0 0 1-1-34 24 24 0 0 1 46-4 19 19 0 0 1 3 38z"
        className="fill-card stroke-primary/60"
        strokeWidth="1.5"
      />
      <path d="M112 66h22M208 66h-22" className={line} strokeWidth="2" strokeLinecap="round" />
      <Page x={136} y={35} tone="same" />
    </Drawing>
  )
}

/** Three files: two with the same content, one without a match. */
function Find() {
  return (
    <Drawing>
      <path d="M92 66h52" className={line} strokeWidth="2" strokeLinecap="round" />
      <circle cx="118" cy="66" r="11" className="fill-primary" />
      <path
        d="m113 66 4 4 7-8"
        className="fill-none stroke-primary-foreground"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Page x={40} y={35} tone="same" tilt={-3} />
      <Page x={148} y={35} tone="same" tilt={3} />
      <Page x={236} y={35} tone="other" tilt={-2} />
    </Drawing>
  )
}

/** One file is ticked, the others are outlined only. */
function Choose() {
  return (
    <Drawing>
      <rect
        x="92"
        y="16"
        width="72"
        height="98"
        rx="12"
        className="fill-primary/10 stroke-primary"
        strokeWidth="1.5"
      />
      <Page x={104} y={24} tone="same" />
      <circle cx="128" cy="101" r="7" className="fill-primary" />
      <path
        d="m124.5 101 2.5 2.5 4.5-5"
        className="fill-none stroke-primary-foreground"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Page x={184} y={24} tone="going" />
      <circle cx="208" cy="101" r="6.25" className="fill-none stroke-input" strokeWidth="1.5" />
      <Page x={20} y={24} tone="going" />
      <circle cx="44" cy="101" r="6.25" className="fill-none stroke-input" strokeWidth="1.5" />
      <Page x={256} y={24} tone="going" />
      <circle cx="280" cy="101" r="6.25" className="fill-none stroke-input" strokeWidth="1.5" />
    </Drawing>
  )
}

/** The kept file stays, an extra copy goes to the bin after a confirmation. */
function Remove() {
  return (
    <Drawing>
      <Page x={42} y={35} tone="same" />
      <Page x={148} y={35} tone="going" tilt={6} />
      <path
        d="M206 66h30m-7-7 7 7-7 7"
        className="fill-none stroke-subtle"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M252 50h36M263 50v-6h14v6M256 50l3 42h22l3-42M266 60v22M274 60v22"
        className="fill-none stroke-subtle"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Drawing>
  )
}

const DRAWINGS: Record<JourneyStepId, () => ReactNode> = {
  connect: Connect,
  find: Find,
  review: Choose,
  free: Remove,
}

/** A simple picture of one of the four steps. The text beside it says the same. */
export function Illustration({ step }: { step: JourneyStepId }) {
  const Picture = DRAWINGS[step]
  return <Picture />
}
