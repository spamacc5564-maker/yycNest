import Link from 'next/link'
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn('size-8 shrink-0', className)}
    >
      <path
        d="M16 2c-6.1 0-11 4.8-11 10.8C5 21 16 30 16 30s11-9 11-17.2C27 6.8 22.1 2 16 2z"
        fill="var(--primary)"
      />
      <path
        d="M10 14.5l6-5 6 5V20h-4v-3.5h-4V20h-4z"
        fill="var(--primary-foreground)"
      />
    </svg>
  )
}

export function Logo({
  className,
  href = '/',
  showWordmark = true,
}: {
  className?: string
  href?: string
  showWordmark?: boolean
}) {
  return (
    <Link
      href={href}
      className={cn(
        'group inline-flex items-center gap-2 rounded-md text-foreground',
        className,
      )}
      aria-label="YYC Nest home"
    >
      <LogoMark className="transition-transform duration-300 group-hover:-translate-y-0.5" />
      {showWordmark && (
        <span className="font-display text-lg font-extrabold tracking-tight">
          YYC<span className="text-primary"> Nest</span>
        </span>
      )}
    </Link>
  )
}

export default Logo
