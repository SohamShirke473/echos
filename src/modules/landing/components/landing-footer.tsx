import Link from "next/link";

export function LandingFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-border/60 bg-background pt-16">
      {/* Top Link Row (Daylight Image 6 layout) */}
      <div className="mx-auto max-w-6xl px-6 pb-16 sm:px-8 sm:pb-24">
        <div className="flex flex-col justify-between gap-10 sm:flex-row">
          <div className="space-y-2">
            <p className="text-sm font-semibold tracking-tight text-foreground">
              Echos
            </p>
            <p className="text-xs text-muted-foreground">
              © 2026 Echos. All rights reserved.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-10 text-xs sm:gap-16">
            <div className="space-y-2.5">
              <p className="font-medium text-foreground">Product</p>
              <ul className="space-y-2 text-muted-foreground">
                <li>
                  <a
                    href="#agents"
                    className="transition-colors hover:text-foreground"
                  >
                    Agents
                  </a>
                </li>
                <li>
                  <a
                    href="#capabilities"
                    className="transition-colors hover:text-foreground"
                  >
                    Capabilities
                  </a>
                </li>
                <li>
                  <a
                    href="#how-it-works"
                    className="transition-colors hover:text-foreground"
                  >
                    How it works
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-medium text-foreground">Workspace</p>
              <ul className="space-y-2 text-muted-foreground">
                <li>
                  <Link
                    href="/dashboard"
                    className="transition-colors hover:text-foreground"
                  >
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link
                    href="/sign-up"
                    className="transition-colors hover:text-foreground"
                  >
                    Create account
                  </Link>
                </li>
                <li>
                  <Link
                    href="/sign-in"
                    className="transition-colors hover:text-foreground"
                  >
                    Sign in
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-medium text-foreground">Capabilities</p>
              <ul className="space-y-2 text-muted-foreground">
                <li>Custom Bots</li>
                <li>Long-Term Memory</li>
                <li>Browser Automation</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Monumental Daylight-Inspired Wordmark + Atmospheric Light Band */}
      <div className="relative flex flex-col items-center overflow-hidden pt-6">
        <div
          aria-hidden="true"
          className="pointer-events-none select-none font-serif text-[clamp(6.5rem,24vw,19rem)] leading-[0.82] font-normal tracking-[-0.04em] text-foreground/[0.08] dark:text-foreground/[0.12]"
        >
          Echos
        </div>

        {/* Luminous Atmospheric Horizon Band */}
        <div
          aria-hidden="true"
          className="relative -mt-8 h-36 w-full overflow-hidden sm:-mt-14 sm:h-48"
        >
          <div className="absolute inset-0 bg-gradient-to-t from-sky-200/75 via-sky-100/45 to-transparent dark:from-sky-900/45 dark:via-indigo-950/25 dark:to-transparent" />
          <div
            className="absolute inset-0 opacity-60 dark:opacity-35"
            style={{
              backgroundImage:
                "radial-gradient(ellipse 65% 80% at 50% 100%, rgba(125, 211, 252, 0.55), transparent 72%), radial-gradient(ellipse 35% 55% at 28% 100%, rgba(251, 191, 36, 0.25), transparent 70%), radial-gradient(ellipse 35% 55% at 72% 100%, rgba(167, 139, 250, 0.28), transparent 70%)",
            }}
          />
          {/* Subtle echo ripples */}
          <svg
            viewBox="0 0 1200 220"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full opacity-35 dark:opacity-25"
          >
            <title>Atmospheric light rays</title>
            <g
              stroke="currentColor"
              fill="none"
              className="text-sky-600/40 dark:text-sky-300/35"
            >
              <ellipse cx="600" cy="230" rx="220" ry="70" strokeWidth="1" />
              <ellipse cx="600" cy="230" rx="380" ry="115" strokeWidth="1" />
              <ellipse cx="600" cy="230" rx="540" ry="160" strokeWidth="1" />
              <line
                x1="600"
                y1="220"
                x2="430"
                y2="20"
                strokeWidth="1"
                opacity="0.45"
              />
              <line
                x1="600"
                y1="220"
                x2="600"
                y2="0"
                strokeWidth="1.25"
                opacity="0.55"
              />
              <line
                x1="600"
                y1="220"
                x2="770"
                y2="20"
                strokeWidth="1"
                opacity="0.45"
              />
            </g>
          </svg>
        </div>
      </div>
    </footer>
  );
}
