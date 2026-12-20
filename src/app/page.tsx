import {
  CapabilitiesBentoSection,
  HeroSection,
  InteractiveAgentsSection,
  LandingFooter,
  LandingNavbar,
  WorkflowStepsSection,
} from "@/modules/landing";

export default function Home() {
  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <LandingNavbar />
      <main className="flex-1 pt-15">
        <HeroSection />
        <InteractiveAgentsSection />
        <CapabilitiesBentoSection />
        <WorkflowStepsSection />
      </main>
      <LandingFooter />
    </div>
  );
}
