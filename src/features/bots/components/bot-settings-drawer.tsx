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
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { getRandomBotAvatarId } from "@/features/bots/avatar";
import { BotAvatar } from "@/features/bots/components/bot-avatar";
import { useBotMutations } from "@/features/bots/hooks/use-bot-mutations";
import { type BotFormValues, botFormSchema } from "@/features/bots/schema";

type BotSettingsDrawerProps = {
  chatId: string;
  initialValues: BotFormValues;
};

export function BotSettingsDrawer({
  chatId,
  initialValues,
}: BotSettingsDrawerProps) {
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
    <Drawer open={open} onOpenChange={setOpen} swipeDirection="right">
      <DrawerTrigger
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
      </DrawerTrigger>
      <DrawerContent className="data-[swipe-axis=x]:w-96 data-[swipe-axis=x]:max-w-[calc(100vw-1rem)]">
        <DrawerHeader className="px-5 pt-5 pb-0 text-left">
          <DrawerTitle>Bot settings</DrawerTitle>
          <DrawerDescription>
            Update this bot’s name, role, avatar, and instructions.
          </DrawerDescription>
        </DrawerHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
            <section
              aria-labelledby="bot-avatar-label"
              className="flex items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <BotAvatar avatar={avatarId ?? initialValues.avatar} />
                <div className="min-w-0">
                  <h3 id="bot-avatar-label" className="text-sm font-medium">
                    Avatar
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Choose a face for your bot.
                  </p>
                </div>
              </div>
              <Button
                aria-label="Shuffle bot avatar"
                className="shrink-0"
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
                Shuffle
              </Button>
            </section>

            <FieldGroup>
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
            </FieldGroup>

            <Separator />

            <section
              aria-labelledby="delete-bot-heading"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1">
                <h3 id="delete-bot-heading" className="text-sm font-medium">
                  Delete bot
                </h3>
                <p className="text-sm text-muted-foreground">
                  Permanently delete this bot and its direct chats.
                </p>
              </div>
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
                      className="self-start"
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
                      This permanently deletes this bot and its direct chats.
                      This action can’t be undone.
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
            </section>

            {actionError && (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            )}
            {saved && (
              <output className="text-sm text-muted-foreground">
                Settings saved.
              </output>
            )}
          </div>

          <DrawerFooter className="flex-row justify-end border-t px-5 py-4">
            <DrawerClose
              render={
                <Button
                  disabled={form.formState.isSubmitting}
                  type="button"
                  variant="outline"
                />
              }
            >
              Cancel
            </DrawerClose>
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
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
