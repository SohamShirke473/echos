"use client";

import { useForm } from "@tanstack/react-form";
import { Check, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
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
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { BotAvatar } from "@/modules/bots";
import { deleteGroupChannel, updateGroupChannel } from "../actions";
import { type UpdateGroupInput, updateGroupSchema } from "../schema";
import type { SelectableBot } from "./create-group-dialog";

export interface ManageGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channelId: string;
  initialName: string;
  initialBotIds: string[];
  initialDefaultBotId: string | null;
  availableBots: SelectableBot[];
}

function getFirstError(
  errors: Array<{ message?: string } | undefined>,
): string | null {
  return errors.find((error) => error?.message)?.message ?? null;
}

export function ManageGroupDialog({
  open,
  onOpenChange,
  channelId,
  initialName,
  initialBotIds,
  initialDefaultBotId,
  availableBots,
}: ManageGroupDialogProps) {
  const router = useRouter();
  const formId = useId();
  const [serverError, setServerError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, startDeleteTransition] = useTransition();

  const form = useForm({
    defaultValues: {
      name: initialName,
      botIds: initialBotIds,
      defaultBotId: initialDefaultBotId,
    } as UpdateGroupInput,
    validators: {
      onSubmit: updateGroupSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const result = await updateGroupChannel(channelId, value);

      if (!result.success) {
        setServerError(result.error);
        return;
      }

      onOpenChange(false);
      router.refresh();
    },
  });

  useEffect(() => {
    if (open) {
      setServerError(null);
      form.reset({
        name: initialName,
        botIds: initialBotIds,
        defaultBotId: initialDefaultBotId,
      });
    }
  }, [open, initialName, initialBotIds, initialDefaultBotId, form]);

  const handleConfirmDelete = () => {
    setServerError(null);
    startDeleteTransition(async () => {
      const result = await deleteGroupChannel(channelId);
      if (!result.success) {
        setServerError(result.error);
        setDeleteOpen(false);
        return;
      }
      setDeleteOpen(false);
      onOpenChange(false);
      router.push("/dashboard");
      router.refresh();
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Group settings</DialogTitle>
            <DialogDescription>
              Rename this group, manage its bots, or change the default
              responder.
            </DialogDescription>
          </DialogHeader>

          <form
            id={formId}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
            className="flex flex-col gap-5"
          >
            <FieldGroup>
              <form.Field name="name">
                {(field) => {
                  const error = getFirstError(field.state.meta.errors);
                  return (
                    <Field>
                      <FieldLabel htmlFor={`${formId}-name`}>
                        Group name
                      </FieldLabel>
                      <Input
                        id={`${formId}-name`}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        aria-invalid={Boolean(error)}
                      />
                      {error && (
                        <p className="text-xs text-destructive">{error}</p>
                      )}
                    </Field>
                  );
                }}
              </form.Field>

              <form.Field name="botIds">
                {(field) => {
                  const error = getFirstError(field.state.meta.errors);
                  const selectedIds = field.state.value;

                  const toggleBot = (botId: string) => {
                    const exists = selectedIds.includes(botId);
                    const nextIds = exists
                      ? selectedIds.filter((id) => id !== botId)
                      : [...selectedIds, botId];
                    field.handleChange(nextIds);

                    const currentDefault = form.getFieldValue("defaultBotId");
                    if (!currentDefault || !nextIds.includes(currentDefault)) {
                      form.setFieldValue("defaultBotId", nextIds[0] ?? null);
                    }
                  };

                  return (
                    <Field>
                      <FieldLabel>
                        Group bots ({selectedIds.length} selected)
                      </FieldLabel>
                      <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto rounded-2xl border border-border/70 bg-muted/20 p-2">
                        {availableBots.map((bot) => {
                          const isSelected = selectedIds.includes(bot.id);
                          return (
                            <button
                              key={bot.id}
                              type="button"
                              onClick={() => toggleBot(bot.id)}
                              className={cn(
                                "flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                                isSelected
                                  ? "bg-accent text-accent-foreground"
                                  : "hover:bg-muted/70",
                              )}
                            >
                              <BotAvatar
                                seed={bot.avatarSeed}
                                size={28}
                                alt={`${bot.name} avatar`}
                                className="rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                  {bot.name}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {bot.job}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                  isSelected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-border bg-background",
                                )}
                              >
                                {isSelected && <Check className="size-3" />}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {error && (
                        <p className="text-xs text-destructive">{error}</p>
                      )}
                    </Field>
                  );
                }}
              </form.Field>

              <form.Subscribe
                selector={(state) => ({
                  botIds: state.values.botIds,
                  defaultBotId: state.values.defaultBotId,
                })}
              >
                {({ botIds, defaultBotId }) => {
                  const selectedBots = availableBots.filter((bot) =>
                    botIds.includes(bot.id),
                  );
                  if (selectedBots.length === 0) {
                    return null;
                  }

                  return (
                    <Field>
                      <FieldLabel htmlFor={`${formId}-default-bot`}>
                        Default responder (when nobody is @mentioned)
                      </FieldLabel>
                      <select
                        id={`${formId}-default-bot`}
                        value={defaultBotId ?? selectedBots[0]?.id ?? ""}
                        onChange={(event) =>
                          form.setFieldValue(
                            "defaultBotId",
                            event.target.value || null,
                          )
                        }
                        className="h-9 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
                      >
                        {selectedBots.map((bot) => (
                          <option key={bot.id} value={bot.id}>
                            {bot.name} — {bot.job}
                          </option>
                        ))}
                      </select>
                    </Field>
                  );
                }}
              </form.Subscribe>
            </FieldGroup>

            {serverError && (
              <p
                role="alert"
                className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {serverError}
              </p>
            )}

            <DialogFooter className="flex-row items-center justify-between sm:justify-between">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-3.5" />
                Delete group
              </Button>
              <div className="flex items-center gap-2">
                <DialogClose
                  render={<Button type="button" variant="outline" />}
                >
                  Cancel
                </DialogClose>
                <form.Subscribe
                  selector={(state) => ({
                    isSubmitting: state.isSubmitting,
                  })}
                >
                  {({ isSubmitting }) => (
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting && <Spinner className="size-3.5" />}
                      {isSubmitting ? "Saving..." : "Save changes"}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(nextOpen) => {
          if (!isDeleting) {
            setDeleteOpen(nextOpen);
          }
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete group?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete{" "}
              <span className="font-medium text-foreground">{initialName}</span>{" "}
              and all of its messages. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
            >
              {isDeleting && <Spinner className="size-3.5" />}
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
