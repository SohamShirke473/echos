"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Settings2, Shuffle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { Textarea } from "@/components/ui/textarea";
import { getBotAvatarSeed, getRandomBotAvatarId } from "@/features/bots/avatar";
import { BotAppAccess } from "@/features/bots/components/bot-app-access";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import { BotSandboxAccess } from "@/features/bots/components/bot-sandbox-access";
import { useBotMutations } from "@/features/bots/hooks/use-bot-mutations";
import { type BotFormValues, botFormSchema } from "@/features/bots/schema";

type BotSettingsDialogProps = {
  botId: string;
  chatId: string;
  initialValues: BotFormValues;
  initialSandboxToolsEnabled: boolean;
};

export function BotSettingsDialog({
  botId,
  chatId,
  initialValues,
  initialSandboxToolsEnabled,
}: BotSettingsDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { updateSettings, remove } = useBotMutations();
  const form = useForm<BotFormValues>({
    resolver: zodResolver(botFormSchema),
    defaultValues: initialValues,
  });
  const avatarId = form.watch("avatar");
  const botName = form.watch("name");

  useEffect(() => {
    if (!open) {
      return;
    }

    form.reset(initialValues);
    setActionError(null);
    setSaved(false);
  }, [open, form, initialValues]);

  async function onSubmit(values: BotFormValues) {
    setActionError(null);
    setSaved(false);

    try {
      const result = await updateSettings.mutateAsync({
        chatId,
        input: values,
      });

      if (!result.success) {
        setActionError(result.error);
        return;
      }

      setSaved(true);
    } catch {
      setActionError(
        "We couldn’t save these settings. Check your connection and try again.",
      );
    }
  }

  async function onDeleteBot() {
    setDeleteError(null);
    setIsDeleting(true);

    try {
      const result = await remove.mutateAsync(chatId);

      if (!result.success) {
        setDeleteError(result.error);
        return;
      }

      setDeleteDialogOpen(false);
      setOpen(false);
      router.replace("/dashboard");
    } catch {
      setDeleteError(
        "We couldn’t delete this bot. Check your connection and try again.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            aria-label="Bot settings"
            className="ml-auto"
            size="icon"
            title="Bot settings"
            type="button"
            variant="ghost"
          />
        }
      >
        <Settings2 aria-hidden="true" data-icon="inline-start" />
      </DialogTrigger>
      <DialogContent className="flex max-h-[min(90dvh,56rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 items-center px-6 pt-8 pb-4 text-center">
          <div className="mb-1 flex size-28 items-center justify-center rounded-full border bg-background shadow-[0_18px_40px_-24px_oklch(0.22_0.04_270/0.3)]">
            <BotAvatarImage
              animate
              seed={getBotAvatarSeed(avatarId ?? initialValues.avatar)}
              className="size-24 rounded-full"
            />
          </div>
          <DialogTitle className="text-xl font-semibold tracking-tight">
            {botName || "Bot settings"}
          </DialogTitle>
          <DialogDescription className="max-w-md text-center">
            Update this bot’s name, role, instructions, and app access.
          </DialogDescription>
          <Button
            aria-label="Shuffle bot avatar"
            className="mt-1 rounded-full"
            onClick={() =>
              form.setValue("avatar", getRandomBotAvatarId(avatarId), {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
            size="sm"
            type="button"
            variant="outline"
          >
            <Shuffle aria-hidden="true" data-icon="inline-start" />
            Change avatar
          </Button>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <section className="min-w-0 rounded-2xl border bg-card p-4">
                <Controller
                  control={form.control}
                  name="name"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="bot-settings-name">Name</FieldLabel>
                      <Input
                        {...field}
                        id="bot-settings-name"
                        autoComplete="off"
                        maxLength={60}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </section>

              <section className="min-w-0 rounded-2xl border bg-card p-4">
                <Controller
                  control={form.control}
                  name="job"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="bot-settings-job">Job</FieldLabel>
                      <Input
                        {...field}
                        id="bot-settings-job"
                        autoComplete="off"
                        maxLength={120}
                        aria-invalid={fieldState.invalid}
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </section>

              <section className="min-w-0 rounded-2xl border bg-card p-4">
                <Controller
                  control={form.control}
                  name="instructions"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="bot-settings-instructions">
                        Instructions
                        <span className="font-normal text-muted-foreground">
                          Optional
                        </span>
                      </FieldLabel>
                      <Textarea
                        {...field}
                        id="bot-settings-instructions"
                        className="min-h-28 resize-y"
                        maxLength={2000}
                        value={field.value ?? ""}
                        aria-invalid={fieldState.invalid}
                      />
                      <FieldDescription>
                        Guide how your bot should respond.
                      </FieldDescription>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </section>

              <div className="min-w-0 rounded-2xl border bg-card p-4 sm:col-span-2">
                <BotAppAccess botId={botId} open={open} />
              </div>

              <div className="min-w-0 rounded-2xl border bg-card p-4 sm:col-span-2">
                <BotSandboxAccess
                  botId={botId}
                  initialEnabled={initialSandboxToolsEnabled}
                  open={open}
                />
              </div>
            </FieldGroup>

            {actionError && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {actionError}
              </p>
            )}
            {saved && (
              <output className="mt-4 block text-sm text-muted-foreground">
                Settings saved.
              </output>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 flex-col-reverse justify-between rounded-none px-6 py-4 sm:flex-row">
            <AlertDialog
              open={deleteDialogOpen}
              onOpenChange={(nextOpen) => {
                if (isDeleting) {
                  return;
                }

                setDeleteDialogOpen(nextOpen);
                if (!nextOpen) {
                  setDeleteError(null);
                }
              }}
            >
              <AlertDialogTrigger
                render={
                  <Button
                    disabled={form.formState.isSubmitting}
                    type="button"
                    variant="destructive"
                  />
                }
              >
                <Trash2 aria-hidden="true" data-icon="inline-start" />
                Delete bot
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {botName}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes this bot and its direct chats. This
                    action can’t be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {deleteError && (
                  <p role="alert" className="text-sm text-destructive">
                    {deleteError}
                  </p>
                )}
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isDeleting}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    disabled={isDeleting}
                    onClick={onDeleteBot}
                    type="button"
                    variant="destructive"
                  >
                    {isDeleting ? (
                      <>
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          data-icon="inline-start"
                        />
                        Deleting…
                      </>
                    ) : (
                      "Delete bot"
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <div className="flex justify-end gap-2">
              <DialogClose
                render={
                  <Button
                    disabled={form.formState.isSubmitting}
                    type="button"
                    variant="outline"
                  />
                }
              >
                Cancel
              </DialogClose>
              <Button disabled={form.formState.isSubmitting} type="submit">
                {form.formState.isSubmitting ? (
                  <>
                    <LoaderCircle
                      aria-hidden="true"
                      className="animate-spin"
                      data-icon="inline-start"
                    />
                    Saving…
                  </>
                ) : (
                  "Save settings"
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
