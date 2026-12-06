import { Logo } from '@/components/brand/logo'
import { DotMapBackground } from '@/components/brand/dot-map-background'

export function AuthShell({
  title,
  description,
  subtitle,
  footer,
  children,
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  subtitle?: React.ReactNode
  footer?: React.ReactNode
  children?: React.ReactNode
}) {
  const lead = description ?? subtitle
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-ink text-ink-foreground lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo className="text-ink-foreground [&_span]:text-ink-foreground" />
        <div className="relative z-10 flex max-w-md flex-col gap-4">
          <p className="font-display text-4xl font-extrabold leading-tight tracking-tight text-balance">
            223 communities. One that fits how you live.
          </p>
          <p className="leading-relaxed text-ink-foreground/75">
            Four AI agents rank Calgary communities using seven City of Calgary open datasets and show their work.
          </p>
        </div>
        <DotMapBackground tone="dark" className="absolute inset-0" />
      </aside>

      <main className="flex flex-col items-center justify-center px-5 py-12 sm:px-8">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <div className="lg:hidden">
            <Logo />
          </div>
          {(title || lead) && (
            <div className="flex flex-col gap-2">
              {title && <h1 className="font-display text-3xl font-extrabold tracking-tight">{title}</h1>}
              {lead && <p className="leading-relaxed text-muted-foreground">{lead}</p>}
            </div>
          )}
          {children}
          {footer && <div className="text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

export default AuthShell
