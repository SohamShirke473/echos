"use client";

import { AtSign, Brain, Globe, Plug, Sparkles, Workflow } from "lucide-react";
import { useEffect, useState } from "react";
import { BotAvatar } from "@/modules/bots/components/bot-avatar";

interface DemoPersona {
  id: string;
  name: string;
  shortLabel: string;
  role: string;
  seed: string;
  tools: string[];
  userPrompt: string;
  thinkingLabel: string;
  response: string;
  artifactTitle: string;
  artifactRows: Array<{ label: string; value: string; delta?: string }>;
}

const PERSONAS: DemoPersona[] = [
  {
    id: "research",
    name: "Atlas",
    shortLabel: "Research",
    role: "Live web research & competitive synthesis",
    seed: "cobalt-atlas-104",
    tools: ["Web Search", "Long-Term Memory"],
    userPrompt:
      "Compare how top AI workspaces handle per-agent tool permissions.",
    thinkingLabel: "Searching live web & recalling saved notes...",
    response:
      "Most platforms share one global API key across every agent. Echos isolates permissions per bot, so your Research bot stays read-only while Ops can create Linear tickets.",
    artifactTitle: "Permission Model Comparison",
    artifactRows: [
      { label: "Per-bot tool scoping", value: "Isolated", delta: "Echos" },
      {
        label: "Semantic memory",
        value: "Automatic",
        delta: "Persistent",
      },
      {
        label: "Live web verification",
        value: "Cited sources",
        delta: "Real-time",
      },
    ],
  },
  {
    id: "ops",
    name: "Nova",
    shortLabel: "Ops",
    role: "Triage, Linear issues & inbox coordination",
    seed: "lunar-nova-208",
    tools: ["Linear", "Gmail", "Memory"],
    userPrompt:
      "Check our unread launch blockers and draft a prioritized triage list.",
    thinkingLabel: "Querying connected Linear & Gmail apps...",
    response:
      "Found 2 high-priority items from this morning. I grouped them by owner and saved your Q4 release freeze date to memory so future sprints respect it automatically.",
    artifactTitle: "Launch Triage Summary",
    artifactRows: [
      { label: "OAuth callback retry", value: "Urgent", delta: "ECH-138" },
      { label: "Mobile sidebar sheet", value: "High", delta: "ECH-141" },
      { label: "Memory export CSV", value: "Queued", delta: "ECH-144" },
    ],
  },
  {
    id: "engineering",
    name: "Cipher",
    shortLabel: "Code",
    role: "Architecture reviews & GitHub PR summaries",
    seed: "prism-cipher-312",
    tools: ["GitHub", "Web Docs", "Memory"],
    userPrompt:
      "Review our latest chat streaming route for edge cases before merge.",
    thinkingLabel: "Inspecting session teardown & stream lifecycle...",
    response:
      "Stream teardown closes external tool sessions cleanly on finish, preventing dangling connections. Recommend adding a short timeout guard on external fetches.",
    artifactTitle: "PR Review Checklist",
    artifactRows: [
      { label: "Session cleanup", value: "Verified", delta: "Pass" },
      { label: "Workspace isolation", value: "Enforced", delta: "Pass" },
      {
        label: "External fetch timeout",
        value: "Suggested",
        delta: "+12 lines",
      },
    ],
  },
  {
    id: "writing",
    name: "Quill",
    shortLabel: "Writing",
    role: "Product copy, changelogs & founder memos",
    seed: "velvet-quill-419",
    tools: ["Long-Term Memory", "Group Handoff"],
    userPrompt:
      "Turn Atlas's research and Nova's triage into a concise weekly update.",
    thinkingLabel: "Pulling brand tone preferences from memory...",
    response:
      "Drafted in your preferred crisp, no-fluff tone. Highlighted the per-bot app permissions milestone first, followed by the two launch blockers Nova queued for Friday.",
    artifactTitle: "Weekly Update Outline",
    artifactRows: [
      { label: "Shipped", value: "Per-bot app permissions", delta: "Live" },
      { label: "In Progress", value: "Multi-bot group handoffs", delta: "85%" },
      { label: "Tone Match", value: "Concise · Direct", delta: "Memory" },
    ],
  },
];

const CAPABILITIES_LIST = [
  { icon: AtSign, label: "@mention handoffs" },
  { icon: Brain, label: "Per-bot memory" },
  { icon: Plug, label: "Connected apps" },
  { icon: Globe, label: "Live web search" },
  { icon: Sparkles, label: "Custom prompts" },
  { icon: Workflow, label: "Background sync" },
] as const;

function StreamingParagraph({ text }: { text: string }) {
  const words = text.split(/\s+/).map((word, pos) => ({
    word,
    tokenId: `${word}-${pos}`,
  }));
  const [visibleCount, setVisibleCount] = useState(words.length);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      setVisibleCount(words.length);
      return;
    }

    setVisibleCount(0);
    let current = 0;
    const interval = window.setInterval(() => {
      current += 2;
      if (current >= words.length) {
        setVisibleCount(words.length);
        window.clearInterval(interval);
      } else {
        setVisibleCount(current);
      }
    }, 36);

    return () => window.clearInterval(interval);
  }, [words.length]);

  return (
    <p className="text-[13.5px] leading-relaxed text-foreground/90">
      {words.map((item, pos) => (
        <span key={item.tokenId}>
          <span className={`t-stream-w ${pos < visibleCount ? "is-in" : ""}`}>
            {item.word}
          </span>
          {pos < words.length - 1 ? " " : ""}
        </span>
      ))}
    </p>
  );
}

export function InteractiveAgentsSection() {
  const [activeId, setActiveId] = useState<string>(PERSONAS[0].id);
  const activePersona = PERSONAS.find((p) => p.id === activeId) ?? PERSONAS[0];

  return (
    <section id="agents" className="border-t border-border/60 py-20 sm:py-28">
      <div className="mx-auto max-w-6xl px-6 sm:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          {/* Left Column (Gumloop Image 9 style) */}
          <div className="lg:sticky lg:top-24">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wide text-muted-foreground">
              <span>Agents</span>
              <span aria-hidden="true">→</span>
            </div>

            <h2 className="mt-4 text-3xl leading-[1.1] font-medium tracking-[-0.03em] text-foreground sm:text-[2.5rem]">
              Build specialists.
              <span className="block text-muted-foreground">
                Let them collaborate.
              </span>
            </h2>

            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              Give each bot a clear role, its own long-term memory, and only the
              connected apps it needs. Chat 1-on-1 or bring them together in a
              shared group channel.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3.5 border-t border-border/70 pt-6">
              {CAPABILITIES_LIST.map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-2.5 text-[13.5px] font-medium text-foreground/90"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Interactive Persona Rail + Live Conversation Pane */}
          <div className="overflow-hidden rounded-3xl border border-border/80 bg-card shadow-[0_16px_44px_-16px_rgba(0,0,0,0.08)] dark:shadow-[0_16px_44px_-16px_rgba(0,0,0,0.45)]">
            <div className="grid sm:grid-cols-[112px_1fr]">
              {/* Vertical Agent Rail */}
              <div
                role="tablist"
                aria-label="Bot personas"
                className="flex flex-row gap-1.5 overflow-x-auto border-b border-border/70 bg-surface-subtle/80 p-2.5 sm:flex-col sm:border-r sm:border-b-0 sm:p-3"
              >
                {PERSONAS.map((persona) => {
                  const selected = persona.id === activePersona.id;
                  return (
                    <button
                      key={persona.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveId(persona.id)}
                      className={`t-press flex shrink-0 flex-col items-center gap-1.5 rounded-2xl px-3 py-2.5 text-center transition-colors duration-200 ${
                        selected
                          ? "bg-card text-foreground shadow-xs ring-1 ring-border/80"
                          : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                      }`}
                    >
                      <BotAvatar
                        seed={persona.seed}
                        size={34}
                        className="rounded-xl"
                      />
                      <span className="text-[11.5px] font-medium">
                        {persona.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Persona Stage */}
              <div
                role="tabpanel"
                className="flex min-h-[500px] flex-col justify-between p-6 sm:p-8"
              >
                <div className="space-y-5">
                  {/* Persona Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="flex items-center gap-3">
                      <BotAvatar
                        seed={activePersona.seed}
                        size={40}
                        className="rounded-xl"
                      />
                      <div>
                        <h3 className="text-base font-semibold tracking-tight text-foreground">
                          {activePersona.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {activePersona.role}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activePersona.tools.map((tool) => (
                        <span
                          key={tool}
                          className="rounded-full border border-border/70 bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* User Prompt */}
                  <div className="rounded-2xl bg-surface-subtle px-4 py-3 text-[13.5px] text-foreground">
                    {activePersona.userPrompt}
                  </div>

                  {/* Thinking Shimmer State + Streamed Response */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      <span
                        className="t-shimmer font-mono text-[11.5px]"
                        data-text={activePersona.thinkingLabel}
                      >
                        {activePersona.thinkingLabel}
                      </span>
                    </div>

                    <StreamingParagraph
                      key={activePersona.id}
                      text={activePersona.response}
                    />
                  </div>
                </div>

                {/* Structured Artifact Table */}
                <div className="mt-6 overflow-hidden rounded-2xl border border-border/70 bg-surface-subtle/60">
                  <div className="border-b border-border/60 px-3.5 py-2 text-[11.5px] font-medium text-muted-foreground">
                    {activePersona.artifactTitle}
                  </div>
                  <div className="divide-y divide-border/60">
                    {activePersona.artifactRows.map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                      >
                        <span className="font-medium text-foreground">
                          {row.label}
                        </span>
                        <div className="flex items-center gap-2.5">
                          <span className="text-muted-foreground">
                            {row.value}
                          </span>
                          {row.delta && (
                            <span className="rounded-md bg-background px-1.5 py-0.5 font-mono text-[10.5px] text-foreground ring-1 ring-border/70">
                              {row.delta}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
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
