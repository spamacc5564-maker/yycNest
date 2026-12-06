'use client'

import { useState } from 'react'
import {
  Building,
  Building2,
  Check,
  Dumbbell,
  Hospital,
  House,
  Landmark,
  Library,
  School,
  Trees,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export const PRIORITY_META: Record<string, { label: string; icon: LucideIcon }> = {
  parks: { label: 'Parks', icon: Trees },
  recreation: { label: 'Recreation', icon: Dumbbell },
  schools: { label: 'Schools', icon: School },
  attraction: { label: 'Attractions', icon: Landmark },
  hospital: { label: 'Hospital', icon: Hospital },
  community_centre: { label: 'Community centre', icon: Users },
  library: { label: 'Library', icon: Library },
}

export const HOME_TYPE_META: Record<string, { label: string; icon: LucideIcon }> = {
  any: { label: 'Any', icon: House },
  detached: { label: 'Detached', icon: House },
  attached: { label: 'Attached', icon: Building },
  condo: { label: 'Condo', icon: Building2 },
}

/**
 * Toggle chip with a satisfying selected state. Purely presentational:
 * the parent owns `selected` and `onClick`.
 */
export function ChoiceChip({
  selected,
  onClick,
  icon: Icon,
  children,
  className,
  disabled,
  role,
}: {
  selected: boolean
  onClick: () => void
  icon?: LucideIcon
  children: React.ReactNode
  className?: string
  disabled?: boolean
  role?: 'radio'
}) {
  const [bump, setBump] = useState(0)

  return (
    <button
      type="button"
      role={role}
      aria-pressed={role ? undefined : selected}
      aria-checked={role ? selected : undefined}
      disabled={disabled}
      onClick={() => {
        setBump((n) => n + 1)
        onClick()
      }}
      className={cn(
        'group inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all duration-200',
        'hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:pointer-events-none disabled:opacity-50',
        selected
          ? 'border-primary bg-primary text-primary-foreground shadow-sm'
          : 'border-input bg-card text-foreground hover:border-foreground/40 hover:bg-accent',
        className,
      )}
    >
      <span key={bump} className={cn('inline-flex items-center gap-2', bump > 0 && 'animate-pop')}>
        {selected ? (
          <Check className="size-4" aria-hidden="true" />
        ) : Icon ? (
          <Icon className="size-4 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
        ) : null}
        {children}
      </span>
    </button>
  )
}
