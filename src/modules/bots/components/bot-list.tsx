"use client";

import { Archive, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
import { deleteBot, setBotArchived } from "../actions";
import { BotAvatar } from "./bot-avatar";
import { CreateBotDialog } from "./create-bot-dialog";
import { UpdateBotDialog } from "./update-bot-dialog";

export interface BotListProps {
  bots: Bot[];
  emptyAvatarSeed?: string;
}

export function BotList({
  bots,
  emptyAvatarSeed = "echo-starter",
}: BotListProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingBot, setEditingBot] = useState<Bot | null>(null);
  const [deletingBot, setDeletingBot] = useState<Bot | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const handleArchive = (id: string) => {
    setActionError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await setBotArchived(id, true);
      setPendingId(null);
      if (!result.success) {
        setActionError(result.error);
        return;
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

  if (bots.length === 0) {
    return (
      <>
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex max-w-md flex-col items-center">
            <BotAvatar
              seed={emptyAvatarSeed}
              animated
              size={56}
              className="mb-5 rounded-2xl shadow-xs"
            />
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Your workspace is ready
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Create your first bot with a custom role and system prompt to get
              started.
            </p>
            <Button
              type="button"
              size="lg"
              className="mt-6"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" />
              Create new bot
            </Button>
          </div>
        </div>
        <CreateBotDialog open={createOpen} onOpenChange={setCreateOpen} />
      </>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-12 sm:px-10">
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Workspace
            </h1>
            <p className="text-sm text-muted-foreground">
              {bots.length} {bots.length === 1 ? "bot" : "bots"}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" />
            New bot
          </Button>
        </div>

        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {actionError}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bots.map((bot) => {
            const isBusy = pendingId === bot.id;
            return (
              <article
                key={bot.id}
                className={cn(
                  "group flex min-h-36 flex-col gap-4 rounded-2xl border border-border/60 bg-card/60 p-5 text-card-foreground transition-all hover:border-border hover:bg-card",
                  isBusy && "pointer-events-none opacity-60",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <BotAvatar
                      seed={bot.avatarSeed}
                      size={40}
                      alt={`${bot.name} avatar`}
                      className="rounded-xl transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-medium">
                        {bot.name}
                      </h2>
                      <p className="truncate text-sm text-muted-foreground">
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
                          className="opacity-60 transition-opacity group-hover:opacity-100"
                          aria-label={`Actions for ${bot.name}`}
                        />
                      }
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem onClick={() => setEditingBot(bot)}>
                        <Pencil className="size-4" />
                        <span>Edit</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleArchive(bot.id)}>
                        <Archive className="size-4" />
                        <span>Archive</span>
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
                  <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {bot.description}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </div>

      <CreateBotDialog open={createOpen} onOpenChange={setCreateOpen} />
      <UpdateBotDialog
        bot={editingBot}
        open={Boolean(editingBot)}
        onOpenChange={(open) => {
          if (!open) setEditingBot(null);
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
              {pendingId === deletingBot?.id && <Spinner className="size-3.5" />}
              {pendingId === deletingBot?.id ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
