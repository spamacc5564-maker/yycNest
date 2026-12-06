import { SiteHeader } from '@/components/landing/site-header'
import { Hero } from '@/components/landing/hero'
import { HowItWorks } from '@/components/landing/how-it-works'
import { AgentsSection } from '@/components/landing/agents-section'
import { DataSection } from '@/components/landing/data-section'
import { ForRealtors } from '@/components/landing/for-realtors'
import { FinalCta, SiteFooter } from '@/components/landing/site-footer'

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <HowItWorks />
        <AgentsSection />
        <DataSection />
        <ForRealtors />
        <FinalCta />
      </main>
      <SiteFooter />
    </>
  )
}
