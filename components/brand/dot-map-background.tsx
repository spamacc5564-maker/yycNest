import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

const MATCHES = [
  { cx: 1180, cy: 170, color: 'var(--primary)', delay: '0s' },
  { cx: 1310, cy: 420, color: 'var(--highlight)', delay: '0.8s' },
  { cx: 1020, cy: 560, color: 'var(--primary)', delay: '1.6s' },
]

export function DotMapBackground({
  className,
  tone = 'light',
}: {
  className?: string
  tone?: 'light' | 'dark'
}) {
  const dotColor =
    tone === 'dark'
      ? 'color-mix(in oklab, var(--background) 22%, transparent)'
      : 'color-mix(in oklab, var(--foreground) 16%, transparent)'

  const patternStyle: CSSProperties = {
    backgroundImage: `radial-gradient(${dotColor} 1.4px, transparent 1.4px)`,
    backgroundSize: '22px 22px',
    maskImage: 'radial-gradient(ellipse 90% 85% at 70% 45%, black 40%, transparent 100%)',
    WebkitMaskImage: 'radial-gradient(ellipse 90% 85% at 70% 45%, black 40%, transparent 100%)',
  }

  return (
    <div aria-hidden="true" className={cn('pointer-events-none overflow-hidden', className)}>
      <div className="absolute inset-0" style={patternStyle} />
      <svg
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
      >
        {MATCHES.map((match) => (
          <g key={`${match.cx}-${match.cy}`}>
            <circle
              cx={match.cx}
              cy={match.cy}
              r="7"
              fill={match.color}
              className="animate-map-pulse"
              style={{ animationDelay: match.delay }}
            />
            <circle cx={match.cx} cy={match.cy} r="7" fill={match.color} />
          </g>
        ))}
      </svg>
    </div>
  )
}
