"use client";

import { formatDistanceToNow } from "date-fns";
import {
  Archive,
  ArchiveRestore,
  Brain,
  Clock,
  MoreHorizontal,
  Pencil,
  Plug,
  Plus,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import type { Bot } from "@/db/schema";
import { cn } from "@/lib/utils";
import {
  type BotWithDmChannel,
  deleteBot,
  setBotArchived,
} from "@/modules/bots/actions";
import { BotAvatar } from "@/modules/bots/components/bot-avatar";
import { CreateBotDialog } from "@/modules/bots/components/create-bot-dialog";
import { UpdateBotDialog } from "@/modules/bots/components/update-bot-dialog";
import type { CreateBotInput } from "@/modules/bots/schema";
import { CreateGroupDialog } from "@/modules/chat/components/create-group-dialog";
import { GroupAvatar } from "@/modules/chat/components/group-avatar";
import { ConnectionsDialog } from "@/modules/connections";
import { BotMemoriesDialog } from "@/modules/memories/components/bot-memories-dialog";
import type { DashboardOverviewData } from "../queries";

export interface WorkspaceOverviewProps {
  bots: BotWithDmChannel[];
  overview: DashboardOverviewData;
  emptyAvatarSeed?: string;
}

interface StarterTemplate {
  id: string;
  name: string;
  job: string;
  description: string;
  systemPrompt: string;
  avatarSeed: string;
}

const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "research",
    name: "Atlas",
    job: "Research Analyst",
    description:
      "Synthesizes live web sources and saves verified findings to memory.",
    systemPrompt:
      "You are Atlas, a meticulous research analyst. Use web search to verify current facts, cite primary sources clearly, and save key findings and user preferences to memory.",
    avatarSeed: "cobalt-atlas-104",
  },
  {
    id: "writing",
    name: "Quill",
    job: "Writing Partner",
    description:
      "Drafts crisp memos, release notes, and updates matched to your voice.",
    systemPrompt:
      "You are Quill, a sharp editorial writing partner. Write concise, clear, jargon-free prose. Learn and remember the user's preferred tone, audience, and formatting conventions.",
    avatarSeed: "velvet-quill-419",
  },
  {
    id: "engineering",
    name: "Cipher",
    job: "Engineering Reviewer",
    description:
      "Reviews architecture decisions, spots edge cases, and tracks stack notes.",
    systemPrompt:
      "You are Cipher, a pragmatic staff software engineer. Prioritize correctness, security, and maintainability. Keep explanations direct and remember project stack conventions.",
    avatarSeed: "prism-cipher-312",
  },
];

function SlidingFilterTabs({
  value,
  onChange,
  activeCount,
  archivedCount,
}: {
  value: "active" | "archived";
  onChange: (next: "active" | "archived") => void;
  activeCount: number;
  archivedCount: number;
}) {
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  const archivedTabRef = useRef<HTMLButtonElement | null>(null);
  const initializedRef = useRef(false);

  const syncPill = (animate: boolean) => {
    const pill = pillRef.current;
    const target =
      value === "active" ? activeTabRef.current : archivedTabRef.current;
    if (!pill || !target) return;

    if (!animate) {
      const prev = pill.style.transition;
      pill.style.transition = "none";
      pill.style.transform = `translateX(${target.offsetLeft}px)`;
      pill.style.width = `${target.offsetWidth}px`;
      void pill.offsetWidth;
      pill.style.transition = prev;
    } else {
      pill.style.transform = `translateX(${target.offsetLeft}px)`;
      pill.style.width = `${target.offsetWidth}px`;
    }
  };

  useLayoutEffect(() => {
    syncPill(initializedRef.current);
    initializedRef.current = true;
  });

  useEffect(() => {
    const onResize = () => syncPill(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  return (
    <div className="t-tabs" role="tablist" aria-label="Filter bots">
      <span ref={pillRef} className="t-tabs-pill" aria-hidden="true" />
      <button
        ref={activeTabRef}
        type="button"
        role="tab"
        aria-selected={value === "active"}
        onClick={() => onChange("active")}
        className="t-tab inline-flex items-center gap-1.5"
      >
        <span>Active</span>
        <span className="font-mono text-[11px] opacity-65">{activeCount}</span>
      </button>
      <button
        ref={archivedTabRef}
        type="button"
        role="tab"
        aria-selected={value === "archived"}
        onClick={() => onChange("archived")}
        className="t-tab inline-flex items-center gap-1.5"
      >
        <span>Archived</span>
        <span className="font-mono text-[11px] opacity-65">
          {archivedCount}
        </span>
      </button>
    </div>
  );
}

export function WorkspaceOverview({
  bots,
  overview,
  emptyAvatarSeed = "echo-starter",
}: WorkspaceOverviewProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"active" | "archived">("active");
  const [createOpen, setCreateOpen] = useState(false);
  const [templateValues, setTemplateValues] = useState<
    Partial<CreateBotInput> | undefined
  >(undefined);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<Bot | null>(null);
  const [memoriesBot, setMemoriesBot] = useState<Bot | null>(null);
  const [deletingBot, setDeletingBot] = useState<Bot | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const activeBots = bots.filter((b) => !b.isArchived);
  const archivedBots = bots.filter((b) => b.isArchived);
  const visibleBots = filter === "active" ? activeBots : archivedBots;

  const openBlankCreate = () => {
    setTemplateValues(undefined);
    setCreateOpen(true);
  };

  const openTemplateCreate = (template: StarterTemplate) => {
    setTemplateValues({
      name: template.name,
      job: template.job,
      description: template.description,
      systemPrompt: template.systemPrompt,
      avatarSeed: template.avatarSeed,
    });
    setCreateOpen(true);
  };

  const handleToggleArchive = (id: string, archive: boolean) => {
    setActionError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await setBotArchived(id, archive);
      setPendingId(null);
      if (!result.success) {
        setActionError(result.error);
        return;
      }
      if (!archive && archivedBots.length <= 1) {
        setFilter("active");
      }
      router.refresh();
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingBot) return;
    const targetId = deletingBot.id;
    setActionError(null);
    setPendingId(targetId);
    startTransition(async () => {
      const result = await deleteBot(targetId);
      setPendingId(null);
      if (!result.success) {
        setActionError(result.error);
        return;
      }
      setDeletingBot(null);
      router.refresh();
    });
  };

  return (
    <>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 px-6 py-10 sm:px-10 sm:py-14">
        {/* Minimal Notion-like Editorial Header */}
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <h1 className="font-serif text-3xl font-normal tracking-[-0.02em] text-foreground sm:text-4xl">
              Workspace
            </h1>

            {/* Quiet inline workspace summary (replaces bulky KPI cards) */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground tabular-nums">
              <span>
                <strong className="font-medium text-foreground">
                  {overview.stats.activeBots}
                </strong>{" "}
                {overview.stats.activeBots === 1 ? "bot" : "bots"}
              </span>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span>
                <strong className="font-medium text-foreground">
                  {overview.stats.groupChannels}
                </strong>{" "}
                {overview.stats.groupChannels === 1 ? "group" : "groups"}
              </span>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <span>
                <strong className="font-medium text-foreground">
                  {overview.stats.memories}
                </strong>{" "}
                {overview.stats.memories === 1 ? "memory" : "memories"}
              </span>
              <span aria-hidden="true" className="text-border-strong">
                ·
              </span>
              <button
                type="button"
                onClick={() => setConnectionsOpen(true)}
                className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
              >
                <strong className="font-medium text-foreground">
                  {overview.stats.activeConnections}
                </strong>{" "}
                {overview.stats.activeConnections === 1
                  ? "connected app"
                  : "connected apps"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="t-press rounded-lg text-muted-foreground hover:text-foreground"
              onClick={() => setConnectionsOpen(true)}
            >
              <Plug className="size-3.5" />
              <span>Connections</span>
            </Button>
            {overview.availableBots.length >= 2 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="t-press rounded-lg text-muted-foreground hover:text-foreground"
                onClick={() => setCreateGroupOpen(true)}
              >
                <Users className="size-3.5" />
                <span>New group</span>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              className="t-press ml-1 rounded-lg"
              onClick={openBlankCreate}
            >
              <Plus className="size-3.5" />
              <span>New bot</span>
            </Button>
          </div>
        </header>

        {/* Recently Visited — Notion-style quiet borderless tiles */}
        {overview.recentChannels.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Clock className="size-3.5" />
              <span>Recently visited</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {overview.recentChannels.map((channel) => (
                <Link
                  key={channel.id}
                  href={`/dashboard/chat/${channel.id}`}
                  className="t-press group flex flex-col justify-between gap-3 rounded-xl bg-surface-subtle/70 p-3.5 transition-colors duration-150 hover:bg-surface-subtle"
                >
                  <div className="flex items-center justify-between gap-2">
                    {channel.type === "group" ? (
                      <GroupAvatar
                        bots={channel.bots}
                        size={28}
                        maxVisible={2}
                      />
                    ) : (
                      <BotAvatar
                        seed={channel.bots[0]?.avatarSeed ?? "echo"}
                        size={28}
                        className="rounded-lg"
                      />
                    )}
                    <span className="text-[11px] text-muted-foreground/75">
                      {channel.type === "group" ? "Group" : "DM"}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {channel.name}
                    </p>
                    <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                      {formatDistanceToNow(new Date(channel.updatedAt), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {actionError}
          </div>
        )}

        {/* Bots Gallery — Minimal Notion-style cards */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xs font-medium text-muted-foreground">
              Your bots
            </h2>
            {archivedBots.length > 0 && (
              <SlidingFilterTabs
                value={filter}
                onChange={setFilter}
                activeCount={activeBots.length}
                archivedCount={archivedBots.length}
              />
            )}
          </div>

          {visibleBots.length === 0 && filter === "active" ? (
            <div className="rounded-2xl bg-surface-subtle/50 px-6 py-14 text-center">
              <div className="mx-auto flex max-w-sm flex-col items-center">
                <BotAvatar
                  seed={emptyAvatarSeed}
                  animated
                  size={52}
                  className="mb-4 rounded-2xl shadow-xs"
                />
                <h3 className="font-serif text-2xl font-normal tracking-tight text-foreground">
                  Create your first bot
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Start with a blank prompt or pick a specialist template below.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="t-press mt-5 rounded-lg"
                  onClick={openBlankCreate}
                >
                  <Plus className="size-3.5" />
                  New bot
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleBots.map((bot) => {
                const isBusy = pendingId === bot.id;
                const chatHref =
                  !bot.isArchived && bot.dmChannelId
                    ? `/dashboard/chat/${bot.dmChannelId}`
                    : null;
                const memoryCount = overview.memoryCountsByBot[bot.id] ?? 0;
                const connectionCount =
                  overview.connectionCountsByBot[bot.id] ?? 0;

                return (
                  <article
                    key={bot.id}
                    className={cn(
                      "group relative flex min-h-36 flex-col justify-between gap-4 rounded-xl border border-border/55 bg-card p-4 text-card-foreground transition-[border-color,background-color,transform] duration-200 ease-[var(--ease-out)] hover:border-border hover:bg-surface-subtle/35 active:scale-[0.99]",
                      chatHref &&
                        "has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring",
                      isBusy && "pointer-events-none opacity-60",
                    )}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-3">
                          <BotAvatar
                            seed={bot.avatarSeed}
                            size={36}
                            alt={`${bot.name} avatar`}
                            className="rounded-xl transition-transform duration-200 ease-[var(--ease-out)] group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                          />
                          <div className="min-w-0">
                            <h3 className="truncate text-[14.5px] font-medium tracking-tight text-foreground">
                              {chatHref ? (
                                <Link
                                  href={chatHref}
                                  className="outline-none after:absolute after:inset-0"
                                >
                                  {bot.name}
                                </Link>
                              ) : (
                                bot.name
                              )}
                            </h3>
                            <p className="truncate text-xs text-muted-foreground">
                              {bot.job}
                            </p>
                          </div>
                        </div>

                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                disabled={isBusy}
                                className="relative z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
                                aria-label={`Actions for ${bot.name}`}
                              />
                            }
                          >
                            <MoreHorizontal className="size-4" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                              onClick={() => setEditingBot(bot)}
                            >
                              <Pencil className="size-4" />
                              <span>Edit</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => setMemoriesBot(bot)}
                            >
                              <Brain className="size-4" />
                              <span>Memories</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                handleToggleArchive(bot.id, !bot.isArchived)
                              }
                            >
                              {bot.isArchived ? (
                                <>
                                  <ArchiveRestore className="size-4" />
                                  <span>Restore</span>
                                </>
                              ) : (
                                <>
                                  <Archive className="size-4" />
                                  <span>Archive</span>
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setDeletingBot(bot)}
                            >
                              <Trash2 className="size-4" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>

                      {bot.description && (
                        <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                          {bot.description}
                        </p>
                      )}
                    </div>

                    {/* Quiet inline capability metadata (no heavy pill boxes) */}
                    <div className="relative z-10 flex items-center gap-3 text-[11.5px] text-muted-foreground/85 tabular-nums">
                      <button
                        type="button"
                        onClick={() => setMemoriesBot(bot)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                      >
                        <Brain className="size-3" />
                        <span>
                          {memoryCount}{" "}
                          {memoryCount === 1 ? "memory" : "memories"}
                        </span>
                      </button>
                      <span aria-hidden="true" className="text-border-strong">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingBot(bot)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                      >
                        <Plug className="size-3" />
                        <span>
                          {connectionCount}{" "}
                          {connectionCount === 1 ? "tool" : "tools"}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Quiet Starter Templates (shown when < 3 active bots) */}
        {activeBots.length < 3 && (
          <section className="space-y-3 pt-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5" />
              <span>Templates</span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {STARTER_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => openTemplateCreate(template)}
                  className="t-press group flex flex-col justify-between gap-2.5 rounded-xl bg-surface-subtle/60 p-4 text-left transition-colors duration-150 hover:bg-surface-subtle"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BotAvatar
                        seed={template.avatarSeed}
                        size={30}
                        className="rounded-lg"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {template.name}
                        </p>
                        <p className="truncate text-[11.5px] text-muted-foreground">
                          {template.job}
                        </p>
                      </div>
                    </div>
                    <Plus className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {template.description}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <CreateBotDialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setTemplateValues(undefined);
        }}
        initialValues={templateValues}
      />
      <CreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        availableBots={overview.availableBots}
      />
      <ConnectionsDialog
        open={connectionsOpen}
        onOpenChange={setConnectionsOpen}
      />
      <UpdateBotDialog
        bot={editingBot}
        open={Boolean(editingBot)}
        onOpenChange={(open) => {
          if (!open) setEditingBot(null);
        }}
      />
      <BotMemoriesDialog
        bot={memoriesBot}
        open={Boolean(memoriesBot)}
        onOpenChange={(open) => {
          if (!open) setMemoriesBot(null);
        }}
      />

      <AlertDialog
        open={Boolean(deletingBot)}
        onOpenChange={(open) => {
          if (!open && pendingId !== deletingBot?.id) {
            setDeletingBot(null);
          }
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete bot?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <span className="font-medium text-foreground">
                {deletingBot?.name}
              </span>
              . This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pendingId === deletingBot?.id}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pendingId === deletingBot?.id}
              onClick={handleConfirmDelete}
            >
              {pendingId === deletingBot?.id && (
                <Spinner className="size-3.5" />
              )}
              {pendingId === deletingBot?.id ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
