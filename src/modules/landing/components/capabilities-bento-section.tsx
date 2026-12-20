"use client";

import { Brain, Globe, MousePointer2, Plug } from "lucide-react";
import { BotAvatar } from "@/modules/bots/components/bot-avatar";

export function CapabilitiesBentoSection() {
  return (
    <section
      id="capabilities"
      className="border-t border-border/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6 sm:px-8">
        {/* Centered Editorial Heading */}
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-balance font-serif text-[2.4rem] leading-[1.08] font-normal tracking-[-0.02em] text-foreground sm:text-[3.35rem]">
            A workspace that gets smarter every time you chat.
          </h2>
          <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted-foreground">
            Private to your workspace. Persistent by default. Built to stay fast
            and out of your way.
          </p>
        </div>

        {/* 3x2 Tactile Animated Bento Grid */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* 1. Custom Bots & Roles */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 items-center justify-center sm:h-56">
              <div className="w-full max-w-[244px] rounded-2xl border border-border/80 bg-card p-3.5 shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                <div className="flex items-center gap-3">
                  <BotAvatar
                    seed="solaris-relay-512"
                    size={38}
                    className="rounded-xl transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:scale-105 group-hover:-rotate-3 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-hover:rotate-0"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      Relay
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      Product Strategist
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground ring-1 ring-border/60 transition-transform duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5">
                    Custom instructions
                  </span>
                  <span className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-[10.5px] font-medium text-muted-foreground ring-1 ring-border/60 transition-transform delay-75 duration-200 ease-[var(--ease-out)] group-hover:translate-x-0.5">
                    3D Avatar
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                Custom Bots &amp; Roles
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Give every bot its own system prompt, role, and unique identity.
              </p>
            </div>
          </article>

          {/* 2. Multi-Bot Groups */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 flex-col items-center justify-center gap-3.5 sm:h-56">
              <div className="flex items-center -space-x-2">
                {[
                  { seed: "cobalt-atlas-104", delay: "delay-0" },
                  { seed: "lunar-nova-208", delay: "delay-[40ms]" },
                  { seed: "prism-cipher-312", delay: "delay-[80ms]" },
                  { seed: "velvet-quill-419", delay: "delay-[120ms]" },
                ].map(({ seed, delay }) => (
                  <div
                    key={seed}
                    className={`transition-transform duration-300 ease-[var(--ease-smooth-out)] ${delay} group-hover:-translate-y-1.5 hover:-translate-y-2.5 hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0`}
                  >
                    <BotAvatar
                      seed={seed}
                      size={40}
                      className="rounded-xl ring-2 ring-surface-subtle"
                    />
                  </div>
                ))}
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3 py-1 text-xs shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:scale-[1.03] motion-reduce:transition-none">
                <span className="font-mono font-medium text-sky-600 dark:text-sky-400">
                  @Atlas
                </span>
                <span className="text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5">
                  →
                </span>
                <span className="font-mono font-medium text-foreground">
                  @Nova
                </span>
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                Multi-Bot Groups
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Tag bots with @mentions and watch them hand off work seamlessly.
              </p>
            </div>
          </article>

          {/* 3. Per-Bot Semantic Memory */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 items-center justify-center sm:h-56">
              <div className="relative w-full max-w-[244px]">
                <div className="mx-3 -mb-2 h-6 rounded-t-xl border border-b-0 border-border/60 bg-card/70 transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:-translate-y-2 group-hover:scale-[0.98] motion-reduce:transition-none" />
                <div className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:-translate-y-0.5 motion-reduce:transition-none">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Brain className="size-3.5 text-foreground" />
                      Semantic recall
                    </span>
                    <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      #preference
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed font-medium text-foreground">
                    Always summarize PRs with breaking changes first.
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                Per-Bot Memory
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Facts, preferences, and decisions remembered automatically
                across chats.
              </p>
            </div>
          </article>

          {/* 4. Scoped App Connections */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 items-center justify-center sm:h-56">
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { name: "GitHub", delay: "delay-0" },
                  { name: "Linear", delay: "delay-[50ms]" },
                  { name: "Gmail", delay: "delay-[100ms]" },
                ].map((app) => (
                  <div
                    key={app.name}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border/80 bg-card px-3.5 py-3 shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] ${app.delay} group-hover:-translate-y-1.5 motion-reduce:transition-none`}
                  >
                    <Plug className="size-4 text-foreground" />
                    <span className="text-[11px] font-medium text-foreground">
                      {app.name}
                    </span>
                    <span className="size-1.5 rounded-full bg-emerald-500 transition-transform duration-200 group-hover:scale-125" />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                Scoped App Connections
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Connect your tools once and decide which bots can access each
                one.
              </p>
            </div>
          </article>

          {/* 5. Live Web Search */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 items-center justify-center sm:h-56">
              <div className="w-full max-w-[248px] rounded-2xl border border-border/80 bg-card p-3.5 shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:-translate-y-1 motion-reduce:transition-none">
                <div className="flex items-center gap-2 rounded-lg bg-surface-subtle px-2.5 py-1.5 text-xs text-muted-foreground">
                  <Globe className="size-3.5 shrink-0 text-foreground" />
                  <span className="truncate font-medium text-foreground">
                    Q4 product release notes
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between px-1 text-[11px]">
                  <span
                    className="t-shimmer font-medium"
                    data-text="Verifying live sources"
                  >
                    Verifying live sources
                  </span>
                  <span className="font-mono text-[10.5px] text-foreground">
                    5 citations
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                Live Web Search
              </h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Bots search the live web, read full pages, and cite sources in
                real time.
              </p>
            </div>
          </article>

          {/* 6. Browser Automation (Coming Next) */}
          <article className="group flex flex-col justify-between rounded-2xl border border-border/60 bg-surface-subtle p-6 transition-[border-color] duration-200 ease-[var(--ease-out)] hover:border-border-strong">
            <div className="flex h-52 items-center justify-center sm:h-56">
              <div className="relative w-full max-w-[252px] overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-transform duration-300 ease-[var(--ease-smooth-out)] group-hover:-translate-y-1 motion-reduce:transition-none">
                {/* Mini Browser Bar */}
                <div className="flex items-center gap-2 border-b border-border/60 bg-surface-subtle/70 px-3 py-2">
                  <div className="flex gap-1">
                    <span className="size-1.5 rounded-full bg-border-strong" />
                    <span className="size-1.5 rounded-full bg-border-strong" />
                    <span className="size-1.5 rounded-full bg-border-strong" />
                  </div>
                  <div className="flex-1 truncate rounded bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                    app.workspace.co/flow
                  </div>
                </div>
                {/* Mini Interactive Page */}
                <div className="relative p-3.5">
                  <div className="space-y-2">
                    <div className="h-2 w-24 rounded-full bg-muted" />
                    <div className="h-2 w-36 rounded-full bg-muted/70" />
                  </div>
                  <div className="mt-3.5 flex items-center justify-between">
                    <span className="h-6 w-16 rounded-md bg-surface-subtle ring-1 ring-border/60" />
                    <span className="inline-flex h-6 items-center rounded-md bg-foreground px-2.5 text-[10px] font-medium text-background">
                      Verify flow
                    </span>
                  </div>
                  {/* Animated Pointer */}
                  <span
                    aria-hidden="true"
                    className="bento-cursor pointer-events-none absolute bottom-2 left-24 flex items-center gap-1 text-foreground drop-shadow-xs"
                  >
                    <MousePointer2 className="size-4 fill-foreground text-background" />
                  </span>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold tracking-tight text-foreground">
                  Browser Automation
                </h3>
                <span className="rounded-full bg-card px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground ring-1 ring-border/70">
                  Coming next
                </span>
              </div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
                Bots open real browser sessions to navigate apps, click flows,
                and verify results.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
