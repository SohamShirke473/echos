"use client";

import { Show, SignUpButton } from "@clerk/nextjs";
import {
  ArrowUp,
  Brain,
  ChevronsLeft,
  Globe,
  Plug,
  Plus,
  Search,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useUiGeneration } from "@/hooks/use-ui-generation";
import { BotAvatar } from "@/modules/bots/components/bot-avatar";
import { GroupAvatar } from "@/modules/chat/components/group-avatar";

const SHOWCASE_BOTS = [
  {
    id: "atlas",
    name: "Atlas",
    job: "Research Analyst",
    avatarSeed: "cobalt-atlas-104",
  },
  {
    id: "nova",
    name: "Nova",
    job: "Ops Lead",
    avatarSeed: "lunar-nova-208",
  },
  {
    id: "cipher",
    name: "Cipher",
    job: "Code Reviewer",
    avatarSeed: "prism-cipher-312",
  },
  {
    id: "quill",
    name: "Quill",
    job: "Writing Partner",
    avatarSeed: "velvet-quill-419",
  },
];

const SHOWCASE_GROUPS = [
  {
    id: "product-launch",
    name: "Product Launch",
    active: true,
    bots: SHOWCASE_BOTS.slice(0, 3),
  },
  {
    id: "weekly-triage",
    name: "Weekly Triage",
    active: false,
    bots: [SHOWCASE_BOTS[1], SHOWCASE_BOTS[3]],
  },
];

export function HeroSection() {
  const [shown, setShown] = useState(false);

  const { ref: headlineRef } = useUiGeneration<HTMLHeadingElement>(
    {
      variant: "text",
      duration: 1400,
      delay: 0,
      particles: true,
      fadeBy: "character",
    },
    { playOnMount: true },
  );

  const { ref: workspaceRef } = useUiGeneration<HTMLDivElement>(
    {
      variant: "ui",
      mode: "skeleton",
      duration: 1600,
      delay: 140,
      maxParts: 42,
      keys: 4,
    },
    { playOnMount: true },
  );

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <section className="relative overflow-hidden pt-16 pb-24 sm:pt-24 sm:pb-32">
      {/* Refined Editorial Studio Gradient (crisp in Light & Dark modes) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        {/* Light mode: airy sunlit silver-sky studio wash */}
        <div
          className="absolute inset-x-0 top-0 h-[720px] dark:hidden"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 80% 50% at 50% -10%, oklch(0.92 0.035 240 / 0.65), transparent 72%), radial-gradient(ellipse 55% 40% at 75% 22%, oklch(0.94 0.025 280 / 0.45), transparent 70%), radial-gradient(ellipse 50% 40% at 22% 28%, oklch(0.95 0.02 70 / 0.4), transparent 70%)",
          }}
        />
        {/* Dark mode: clean obsidian spotlight with subtle cool-indigo atmospheric sheen */}
        <div
          className="hidden h-[720px] dark:block"
          style={{
            backgroundImage:
              "radial-gradient(ellipse 70% 48% at 50% -12%, oklch(0.36 0.06 255 / 0.34), transparent 72%), radial-gradient(ellipse 45% 36% at 50% 42%, oklch(0.28 0.03 265 / 0.2), transparent 72%)",
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background to-transparent" />
      </div>

      <div className="mx-auto max-w-6xl px-6 sm:px-8">
        {/* Hero Copy */}
        <div className="max-w-3xl">
          <h1
            ref={headlineRef}
            style={{ fontOpticalSizing: "none" }}
            className="text-balance text-[2.65rem] leading-[1.06] font-medium tracking-[-0.035em] text-foreground sm:text-[3.85rem]"
          >
            Meet your team of{" "}
            <span className="font-serif text-[1.04em] font-normal italic tracking-[-0.02em]">
              autonomous
            </span>{" "}
            AI bots
          </h1>

          <div className={`t-stagger ${shown ? "is-shown" : ""}`}>
            <p className="t-stagger-line t-stagger-line--1 mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-[17px]">
              Create specialized bots with custom prompts, collaborate in
              multi-bot group channels with{" "}
              <code className="rounded bg-muted/80 px-1.5 py-0.5 font-mono text-[0.88em] text-foreground">
                @mentions
              </code>
              , persist per-bot semantic memory, and connect your tools once.
            </p>

            <div className="t-stagger-line t-stagger-line--2 mt-8 flex flex-wrap items-center gap-3">
              <Suspense
                fallback={
                  <Link
                    href="/dashboard"
                    className="t-press inline-flex h-10.5 items-center justify-center rounded-full bg-foreground px-5 text-sm font-medium text-background"
                  >
                    Get started
                  </Link>
                }
              >
                <Show when="signed-out">
                  <SignUpButton mode="redirect">
                    <button
                      type="button"
                      className="t-press inline-flex h-10.5 items-center justify-center rounded-full bg-foreground px-5.5 text-sm font-medium text-background hover:bg-foreground/90"
                    >
                      Get started free
                    </button>
                  </SignUpButton>
                </Show>
                <Show when="signed-in">
                  <Link
                    href="/dashboard"
                    className="t-press inline-flex h-10.5 items-center justify-center rounded-full bg-foreground px-5.5 text-sm font-medium text-background hover:bg-foreground/90"
                  >
                    Open Workspace
                  </Link>
                </Show>
              </Suspense>

              <a
                href="#agents"
                className="t-press inline-flex h-10.5 items-center justify-center rounded-full border border-border bg-background/85 px-5 text-sm font-medium text-foreground hover:border-border-strong hover:bg-background"
              >
                See bots in action
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Authentic Echos App Showcase (matches real SidebarInset + ChatView 1:1) */}
      <div className="mx-auto mt-14 max-w-7xl px-4 sm:mt-16 sm:px-8">
        <div
          ref={workspaceRef}
          className="overflow-hidden rounded-[26px] border border-border/80 bg-sidebar p-2 shadow-[0_32px_80px_-24px_rgba(0,0,0,0.12)] sm:p-2.5 dark:border-white/10 dark:shadow-[0_32px_80px_-24px_rgba(0,0,0,0.75)]"
        >
          <div className="grid min-h-[560px] sm:min-h-[600px] md:grid-cols-[232px_1fr]">
            {/* Real WorkspaceSidebar Mirror */}
            <aside className="hidden flex-col justify-between px-2 pt-2 pb-1.5 md:flex">
              <div className="space-y-4">
                {/* Sidebar Header */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-2">
                    <span className="text-[15px] font-semibold tracking-tight text-sidebar-foreground">
                      Echos
                    </span>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <span className="flex size-6 items-center justify-center rounded-md">
                        <Plus className="size-3.5" />
                      </span>
                      <span className="flex size-6 items-center justify-center rounded-md">
                        <ChevronsLeft className="size-3.5" />
                      </span>
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-sidebar-foreground/75">
                      <Search className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1">Search</span>
                      <span className="font-mono text-[11px] text-muted-foreground/60">
                        ⌘K
                      </span>
                    </div>
                    <div className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-sidebar-foreground/75">
                      <Plug className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1">Connections</span>
                      <span className="font-mono text-[11px] text-muted-foreground/60">
                        ⌘J
                      </span>
                    </div>
                  </div>
                </div>

                {/* Groups */}
                <div className="space-y-1">
                  <p className="px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground/75">
                    Groups
                  </p>
                  <div className="space-y-0.5">
                    {SHOWCASE_GROUPS.map((group) => (
                      <div
                        key={group.id}
                        className={`flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] ${
                          group.active
                            ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                            : "text-sidebar-foreground/80"
                        }`}
                      >
                        <GroupAvatar
                          bots={group.bots}
                          size={18}
                          maxVisible={2}
                        />
                        <span className="truncate">{group.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Chats */}
                <div className="space-y-1">
                  <p className="px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground/75">
                    Chats
                  </p>
                  <div className="space-y-0.5">
                    {SHOWCASE_BOTS.map((bot) => (
                      <div
                        key={bot.id}
                        className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-sidebar-foreground/80"
                      >
                        <BotAvatar
                          seed={bot.avatarSeed}
                          size={18}
                          className="rounded-md"
                        />
                        <span className="truncate">{bot.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sidebar Footer */}
              <div className="flex items-center gap-2.5 px-2 pt-3">
                <span className="flex size-6 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-background">
                  S
                </span>
                <span className="truncate text-[13px] font-medium text-sidebar-foreground">
                  Alex Rivera
                </span>
              </div>
            </aside>

            {/* Real SidebarInset + ChatView Mirror */}
            <div className="flex flex-col overflow-hidden rounded-[20px] border border-border/70 bg-background">
              {/* Chat Channel Header */}
              <div className="flex h-13 shrink-0 items-center justify-between border-b border-border/60 px-5">
                <div className="flex items-center gap-3">
                  <GroupAvatar
                    bots={SHOWCASE_BOTS.slice(0, 3)}
                    size={28}
                    maxVisible={3}
                  />
                  <div className="leading-tight">
                    <p className="text-sm font-semibold tracking-tight text-foreground">
                      Product Launch
                    </p>
                    <p className="text-[11.5px] text-muted-foreground">
                      Atlas, Nova, Cipher
                    </p>
                  </div>
                </div>
                <span className="flex size-7 items-center justify-center rounded-lg text-muted-foreground">
                  <Settings2 className="size-4" />
                </span>
              </div>

              {/* Chat Message Stream */}
              <div className="flex flex-1 flex-col justify-between px-5 py-6 sm:px-8">
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
                  {/* User Bubble (matches real Bubble variant="default") */}
                  <div className="ml-auto max-w-lg rounded-2xl bg-muted px-4 py-2.5 text-[14px] leading-relaxed text-foreground">
                    <span className="font-medium">@Atlas</span> check what
                    changed in the latest API release, then hand off to{" "}
                    <span className="font-medium">@Nova</span> to open a Linear
                    task.
                  </div>

                  {/* Atlas Turn */}
                  <div className="flex items-start gap-3">
                    <BotAvatar
                      seed="cobalt-atlas-104"
                      size={32}
                      className="mt-0.5 rounded-xl"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-foreground">
                          Atlas
                        </span>
                        <span className="text-[11px] text-muted-foreground/80">
                          Research Analyst
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
                          <Globe className="size-3" />
                          Searched the web
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground">
                          <Brain className="size-3" />
                          Saved to memory
                        </span>
                      </div>

                      <p className="text-[14px] leading-relaxed text-foreground/90">
                        Found the release notes — scoped session permissions now
                        work out of the box per agent. I saved this to our team
                        notes so future reviews reflect it.{" "}
                        <span className="font-medium text-foreground">
                          @Nova
                        </span>{" "}
                        can you log the upgrade ticket?
                      </p>
                    </div>
                  </div>

                  {/* Nova Turn */}
                  <div className="flex items-start gap-3">
                    <BotAvatar
                      seed="lunar-nova-208"
                      size={32}
                      className="mt-0.5 rounded-xl"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-semibold text-foreground">
                          Nova
                        </span>
                        <span className="text-[11px] text-muted-foreground/80">
                          Ops Lead
                        </span>
                      </div>
                      <p className="text-[14px] leading-relaxed text-foreground/90">
                        Done — created{" "}
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.86em] text-foreground">
                          ECH-142
                        </code>{" "}
                        in Linear and attached Atlas&apos;s release summary for
                        Friday&apos;s sprint.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Real Echos Composer Bar */}
                <div className="mx-auto mt-8 w-full max-w-3xl">
                  <div className="flex items-center justify-between rounded-2xl border border-border/80 bg-muted/35 px-4 py-3 text-[13.5px] text-muted-foreground">
                    <span>Message Product Launch... (@ to mention)</span>
                    <span className="flex size-7 items-center justify-center rounded-full bg-foreground text-background">
                      <ArrowUp className="size-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
