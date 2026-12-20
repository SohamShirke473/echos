"use client";

import { Brain, Check, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import {
  createMemoryAction,
  deleteMemoryAction,
  getBotMemoriesAction,
  updateMemoryAction,
} from "@/actions/memories";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { type MemoryCategory, memoryCategoryValues } from "@/db/schema";
import { MEMORY_CATEGORY_LABELS } from "../schema";
import type { MemoryItem } from "../service";

export interface BotMemoriesDialogProps {
  bot: { id: string; name: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BotMemoriesDialog({
  bot,
  open,
  onOpenChange,
}: BotMemoriesDialogProps) {
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newContent, setNewContent] = useState("");
  const [newCategory, setNewCategory] = useState<MemoryCategory>("fact");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState<MemoryCategory>("fact");

  const [isPending, startTransition] = useTransition();

  const loadMemories = useCallback(async (botId: string) => {
    setLoading(true);
    setError(null);
    const result = await getBotMemoriesAction(botId);
    setLoading(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    setItems(result.data);
  }, []);

  useEffect(() => {
    if (open && bot) {
      setEditingId(null);
      setNewContent("");
      setNewCategory("fact");
      void loadMemories(bot.id);
    }
  }, [open, bot, loadMemories]);

  const handleCreate = (event: React.FormEvent) => {
    event.preventDefault();
    if (!bot || !newContent.trim() || isPending) return;

    setError(null);
    startTransition(async () => {
      const result = await createMemoryAction({
        botId: bot.id,
        content: newContent.trim(),
        category: newCategory,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setItems((prev) => [result.data, ...prev]);
      setNewContent("");
      setNewCategory("fact");
    });
  };

  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setEditContent(item.content);
    setEditCategory(item.category);
    setError(null);
  };

  const handleSaveEdit = (memoryId: string) => {
    if (!editContent.trim() || isPending) return;

    setError(null);
    startTransition(async () => {
      const result = await updateMemoryAction(memoryId, {
        content: editContent.trim(),
        category: editCategory,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setItems((prev) =>
        prev.map((item) => (item.id === memoryId ? result.data : item)),
      );
      setEditingId(null);
    });
  };

  const handleDelete = (memoryId: string) => {
    if (isPending) return;

    setError(null);
    startTransition(async () => {
      const result = await deleteMemoryAction(memoryId);
      if (!result.success) {
        setError(result.error);
        return;
      }

      setItems((prev) => prev.filter((item) => item.id !== memoryId));
      if (editingId === memoryId) {
        setEditingId(null);
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85svh] flex-col gap-4 overflow-hidden sm:max-w-xl">
        <DialogHeader className="flex-row items-start justify-between gap-2 pr-6">
          <div className="space-y-1">
            <DialogTitle className="flex items-center gap-2">
              <Brain className="size-4 text-muted-foreground" />
              <span>{bot ? `${bot.name}'s memories` : "Memories"}</span>
            </DialogTitle>
            <DialogDescription>
              Saved facts, preferences, and instructions retrieved semantically
              during chat.
            </DialogDescription>
          </div>
          {bot && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => void loadMemories(bot.id)}
              disabled={loading}
              aria-label="Refresh memories"
              title="Refresh memories"
            >
              <RefreshCw
                className={loading ? "size-3.5 animate-spin" : "size-3.5"}
              />
            </Button>
          )}
        </DialogHeader>

        <form onSubmit={handleCreate} className="flex flex-col gap-2">
          <Textarea
            value={newContent}
            onChange={(event) => setNewContent(event.target.value)}
            placeholder="Add a memory (e.g. Prefers concise TypeScript examples with Drizzle ORM)"
            rows={2}
            maxLength={2000}
            disabled={isPending}
          />
          <div className="flex items-center justify-between gap-2">
            <NativeSelect
              value={newCategory}
              onChange={(event) =>
                setNewCategory(event.target.value as MemoryCategory)
              }
              disabled={isPending}
              aria-label="Memory category"
              className="w-36"
            >
              {memoryCategoryValues.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  {MEMORY_CATEGORY_LABELS[value]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button
              type="submit"
              size="sm"
              disabled={isPending || newContent.trim().length === 0}
            >
              {isPending ? (
                <Spinner className="size-3.5" />
              ) : (
                <Plus className="size-3.5" />
              )}
              <span>Add memory</span>
            </Button>
          </div>
        </form>

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <Spinner className="size-4" />
              <span>Loading memories…</span>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 px-4 py-8 text-center text-sm text-muted-foreground">
              No memories saved for this bot yet. Add one above or mention
              preferences in chat.
            </div>
          ) : (
            items.map((item) => {
              const isEditing = editingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-lg border border-border/60 bg-card/50 p-3"
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <Textarea
                        value={editContent}
                        onChange={(event) => setEditContent(event.target.value)}
                        rows={2}
                        maxLength={2000}
                        disabled={isPending}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <NativeSelect
                          value={editCategory}
                          onChange={(event) =>
                            setEditCategory(
                              event.target.value as MemoryCategory,
                            )
                          }
                          disabled={isPending}
                          aria-label="Edit memory category"
                          className="w-36"
                        >
                          {memoryCategoryValues.map((value) => (
                            <NativeSelectOption key={value} value={value}>
                              {MEMORY_CATEGORY_LABELS[value]}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setEditingId(null)}
                            disabled={isPending}
                            aria-label="Cancel edit"
                          >
                            <X className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            onClick={() => handleSaveEdit(item.id)}
                            disabled={
                              isPending || editContent.trim().length === 0
                            }
                            aria-label="Save edit"
                          >
                            <Check className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="text-[11px]">
                            {MEMORY_CATEGORY_LABELS[item.category]}
                          </Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {item.isEmbedded ? "Indexed" : "Indexing…"}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                          {item.content}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => startEdit(item)}
                          disabled={isPending}
                          aria-label="Edit memory"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => handleDelete(item.id)}
                          disabled={isPending}
                          aria-label="Delete memory"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
