/** Lightweight animated SVG illustrating local fingerprint matching and master-copy selection. */
export function HeroVisual() {
  return (
    <div className="relative w-full max-w-[340px] select-none" aria-hidden>
      <svg
        viewBox="0 0 340 210"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full drop-shadow-[0_2px_8px_rgb(36_41_35/0.04)]"
      >
        {/* Subtle background grid */}
        <pattern id="cs-hero-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M 20 0 L 0 0 0 20"
            fill="none"
            stroke="var(--border)"
            strokeWidth="0.75"
            opacity="0.7"
          />
        </pattern>
        <rect
          x="1"
          y="1"
          width="338"
          height="208"
          rx="12"
          fill="var(--surface-warm)"
          stroke="var(--border)"
        />
        <rect x="1" y="1" width="338" height="208" rx="12" fill="url(#cs-hero-grid)" />

        {/* Left: Two source file cards being fingerprinted */}
        <g>
          {/* Card 1 (Local) */}
          <rect
            x="20"
            y="26"
            width="132"
            height="64"
            rx="8"
            fill="var(--card)"
            stroke="var(--border)"
          />
          <rect x="30" y="38" width="22" height="22" rx="5" fill="var(--accent)" />
          <path
            d="M37 49h8M41 45v8"
            stroke="var(--primary-strong)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <rect x="60" y="40" width="68" height="6" rx="3" fill="var(--foreground)" opacity="0.82" />
          <rect x="60" y="52" width="44" height="5" rx="2.5" fill="var(--subtle)" opacity="0.55" />
          <rect x="30" y="70" width="112" height="8" rx="4" fill="var(--muted)" />
          <rect
            x="30"
            y="70"
            width="76"
            height="8"
            rx="4"
            fill="var(--primary)"
            opacity="0.45"
            className="animate-pulse-soft"
          />

          {/* Card 2 (Duplicate) */}
          <rect
            x="20"
            y="108"
            width="132"
            height="64"
            rx="8"
            fill="var(--card)"
            stroke="var(--border)"
          />
          <rect x="30" y="120" width="22" height="22" rx="5" fill="var(--muted)" />
          <rect x="37" y="128" width="8" height="6" rx="1.5" stroke="var(--subtle)" strokeWidth="1.4" />
          <rect x="60" y="122" width="76" height="6" rx="3" fill="var(--foreground)" opacity="0.72" />
          <rect x="60" y="134" width="52" height="5" rx="2.5" fill="var(--subtle)" opacity="0.55" />
          <rect x="30" y="152" width="112" height="8" rx="4" fill="var(--muted)" />
          <rect
            x="30"
            y="152"
            width="76"
            height="8"
            rx="4"
            fill="var(--primary)"
            opacity="0.45"
            className="animate-pulse-soft"
          />
        </g>

        {/* Animated scanner sweep over left cards */}
        <g className="animate-scan-sweep">
          <line
            x1="16"
            y1="42"
            x2="156"
            y2="42"
            stroke="var(--primary-strong)"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          <rect x="16" y="42" width="140" height="14" fill="var(--primary)" opacity="0.08" />
        </g>

        {/* Connection lines to match resolution */}
        <path
          d="M152 58 H174 C180 58 182 62 182 68 V96 C182 102 186 104 192 104 H202"
          stroke="var(--primary)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <path
          d="M152 140 H174 C180 140 182 136 182 130 V104"
          stroke="var(--primary)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
          opacity="0.7"
        />
        <circle
          cx="182"
          cy="104"
          r="5"
          fill="var(--card)"
          stroke="var(--primary-strong)"
          strokeWidth="2"
        />

        {/* Right: Matched group outcome */}
        <rect
          x="202"
          y="44"
          width="118"
          height="120"
          rx="10"
          fill="var(--card)"
          stroke="var(--border)"
        />
        <text
          x="216"
          y="65"
          fill="var(--subtle)"
          fontSize="9"
          fontWeight="600"
          letterSpacing="0.06em"
        >
          EXACT MATCH
        </text>

        {/* Keep row */}
        <rect
          x="214"
          y="76"
          width="94"
          height="34"
          rx="6"
          fill="var(--accent)"
          stroke="var(--primary)"
          strokeOpacity="0.4"
        />
        <text x="223" y="92" fill="var(--foreground)" fontSize="10" fontWeight="600">
          Original
        </text>
        <text x="223" y="103" fill="var(--accent-foreground)" fontSize="8.5" fontWeight="600">
          KEEP MASTER
        </text>
        <circle cx="294" cy="93" r="6" fill="var(--primary-strong)" />
        <path
          d="M291.2 93l1.8 1.8 3.6-3.6"
          stroke="var(--primary-foreground)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Review row */}
        <rect
          x="214"
          y="118"
          width="94"
          height="34"
          rx="6"
          fill="var(--surface-warm)"
          stroke="var(--border)"
        />
        <text x="223" y="134" fill="var(--foreground)" fontSize="10" fontWeight="500">
          Copy (1)
        </text>
        <text x="223" y="145" fill="var(--subtle)" fontSize="8.5" fontWeight="500">
          READY TO REVIEW
        </text>

        {/* Footer hash */}
        <text
          x="20"
          y="192"
          fill="var(--subtle)"
          fontSize="9"
          fontFamily="ui-monospace, SFMono-Regular, monospace"
        >
          sha256 · processed locally
        </text>
      </svg>
    </div>
  )
}
