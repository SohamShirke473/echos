import Link from "next/link";
import { BotAvatar } from "@/modules/bots/components/bot-avatar";

function LearnMoreChevron() {
  return (
    <span className="t-learn-chevron" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <title>Arrow</title>
        <path
          className="t-learn-arm t-learn-arm-top"
          d="M6 4L10 8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          className="t-learn-arm t-learn-arm-bot"
          d="M10 8L6 12"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

const STEPS = [
  {
    number: "01",
    title: "Define each bot's role & prompt",
    description:
      "Spin up a specialist in seconds. Give it a job title, custom system prompt, and distinct 3D avatar — or start from a curated template.",
    ctaLabel: "Create your first bot",
    href: "/dashboard",
    preview: (
      <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
        <div className="flex items-center gap-3 border-b border-border/60 pb-4">
          <BotAvatar seed="aurora-scout-701" size={42} className="rounded-xl" />
          <div>
            <p className="text-sm font-semibold text-foreground">Scout</p>
            <p className="text-xs text-muted-foreground">
              Competitive Intelligence Analyst
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            System Prompt
          </p>
          <div className="rounded-xl bg-surface-subtle p-3 font-mono text-xs leading-relaxed text-foreground/85">
            Track product launches and pricing changes. Always cite primary
            sources from live search and save key findings to memory.
          </div>
        </div>
      </div>
    ),
  },
  {
    number: "02",
    title: "Connect workspace apps once",
    description:
      "Authorize GitHub, Linear, Gmail, or Notion once, then toggle per-bot access inside each bot's settings.",
    ctaLabel: "Explore connections",
    href: "/dashboard",
    preview: (
      <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <span className="text-xs font-semibold text-foreground">
            Assigned App Access
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            Scoped per bot
          </span>
        </div>
        <div className="mt-3 divide-y divide-border/60">
          {[
            { name: "GitHub", scope: "Issues & Pull Requests", enabled: true },
            { name: "Linear", scope: "Projects & Triage", enabled: true },
            { name: "Gmail", scope: "Drafts & Threads", enabled: false },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between py-2.5"
            >
              <div>
                <p className="text-xs font-medium text-foreground">
                  {item.name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {item.scope}
                </p>
              </div>
              <span
                className={`inline-flex h-5 w-9 items-center rounded-full p-0.5 ${
                  item.enabled
                    ? "justify-end bg-foreground"
                    : "justify-start bg-muted"
                }`}
              >
                <span className="size-4 rounded-full bg-background shadow-xs" />
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    number: "03",
    title: "Chat, @mention, and remember",
    description:
      "Converse in 1-on-1 DMs or multi-bot group channels. Every bot automatically recalls relevant context and stores new memories in the background.",
    ctaLabel: "Open your workspace",
    href: "/dashboard",
    preview: (
      <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <span className="text-xs font-semibold text-foreground">
            Long-Term Memory
          </span>
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[10.5px] text-emerald-600 dark:text-emerald-400">
            Auto-recalled
          </span>
        </div>
        <div className="mt-3.5 space-y-2.5">
          {[
            {
              tag: "goal",
              text: "Ship Echos v1 landing & dashboard before Friday launch.",
            },
            {
              tag: "instruction",
              text: "Keep weekly summaries under 5 bullet points with owner tags.",
            },
          ].map((mem) => (
            <div
              key={mem.tag}
              className="rounded-xl border border-border/60 bg-surface-subtle p-3"
            >
              <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground ring-1 ring-border/60">
                {mem.tag}
              </span>
              <p className="mt-1.5 text-xs leading-relaxed text-foreground/90">
                {mem.text}
              </p>
            </div>
          ))}
        </div>
      </div>
    ),
  },
] as const;

export function WorkflowStepsSection() {
  return (
    <section
      id="how-it-works"
      className="border-t border-border/60 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-6 sm:px-8">
        {/* Two-Tone Editorial Header (Devin Image 5 style) */}
        <div className="max-w-2xl">
          <h2 className="text-3xl leading-[1.12] font-medium tracking-[-0.03em] text-muted-foreground sm:text-[2.5rem]">
            From blank prompt to autonomous team,
            <span className="block text-foreground">
              Echos keeps every bot in sync.
            </span>
          </h2>
        </div>

        {/* 3 Numbered Rows */}
        <div className="mt-14 divide-y divide-border/60">
          {STEPS.map((step, index) => {
            const isReversed = index % 2 === 1;
            return (
              <div
                key={step.number}
                className={`grid items-center gap-10 py-12 first:pt-4 last:pb-0 lg:gap-16 ${
                  isReversed
                    ? "lg:grid-cols-[1.15fr_0.85fr]"
                    : "lg:grid-cols-[0.85fr_1.15fr]"
                }`}
              >
                <div className={isReversed ? "lg:order-2" : undefined}>
                  <span className="font-mono text-sm font-medium text-muted-foreground/70">
                    {step.number}
                  </span>
                  <h3 className="mt-3 text-2xl font-medium tracking-[-0.025em] text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-3 max-w-md text-[15px] leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                  <Link
                    href={step.href}
                    className="t-learn mt-5 inline-flex items-center gap-1 text-sm font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    <span>{step.ctaLabel}</span>
                    <LearnMoreChevron />
                  </Link>
                </div>

                <div
                  className={`flex min-h-[300px] items-center rounded-3xl border border-border/60 bg-gradient-to-br from-surface-subtle via-surface-subtle to-sky-50/40 p-6 sm:min-h-[340px] sm:p-10 dark:to-sky-950/20 ${
                    isReversed ? "lg:order-1" : ""
                  }`}
                >
                  <div className="w-full">{step.preview}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
