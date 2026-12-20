"use client";

import { useForm } from "@tanstack/react-form";
import { Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import type { Bot } from "@/db/schema";
import { createBot } from "../actions";
import { generateAvatarSeed } from "../avatar";
import { type CreateBotInput, createBotSchema } from "../schema";
import { BotAvatar } from "./bot-avatar";

export interface CreateBotDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (bot: Bot) => void;
  initialValues?: Partial<CreateBotInput>;
}

const DEFAULT_AVATAR_SEED = "lunar-echo-404";

function getInitialValues(
  seed = DEFAULT_AVATAR_SEED,
  overrides?: Partial<CreateBotInput>,
): CreateBotInput {
  return {
    name: overrides?.name ?? "",
    job: overrides?.job ?? "",
    description: overrides?.description ?? "",
    systemPrompt: overrides?.systemPrompt ?? "",
    avatarSeed: overrides?.avatarSeed ?? seed,
  };
}

function getFirstError(
  errors: Array<{ message?: string } | undefined>,
): string | null {
  return errors.find((error) => error?.message)?.message ?? null;
}

export function CreateBotDialog({
  open,
  onOpenChange,
  onCreated,
  initialValues,
}: CreateBotDialogProps) {
  const router = useRouter();
  const formId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useForm({
    defaultValues: getInitialValues(),
    validators: {
      onBlur: createBotSchema,
      onSubmit: createBotSchema,
    },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const result = await createBot(value);

      if (!result.success) {
        setServerError(result.error);
        return;
      }

      form.reset(getInitialValues(generateAvatarSeed()));
      onOpenChange(false);
      onCreated?.(result.data);
      router.refresh();
    },
  });

  useEffect(() => {
    if (open) {
      form.reset(
        getInitialValues(
          initialValues?.avatarSeed ?? generateAvatarSeed(),
          initialValues,
        ),
      );
    }
  }, [open, form, initialValues]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setServerError(null);
      form.reset(getInitialValues());
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create new bot</DialogTitle>
          <DialogDescription>
            Configure your bot&apos;s avatar, role, and system prompt.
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
          {/* Live Avatar Preview */}
          <form.Subscribe
            selector={(state) => ({
              seed: state.values.avatarSeed,
              name: state.values.name,
            })}
          >
            {({ seed, name }) => (
              <div className="flex items-center justify-between gap-4 rounded-2xl bg-muted/40 px-4 py-3">
                <div className="flex items-center gap-3.5">
                  <BotAvatar
                    seed={seed}
                    size={52}
                    animated
                    alt={name ? `${name} avatar preview` : "Bot avatar preview"}
                    className="rounded-xl shadow-xs"
                  />
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">Avatar</span>
                    <span className="text-xs text-muted-foreground">
                      Shuffle to generate a new look
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    form.setFieldValue("avatarSeed", generateAvatarSeed())
                  }
                >
                  <Shuffle className="size-3.5" />
                  Shuffle
                </Button>
              </div>
            )}
          </form.Subscribe>

          <FieldGroup className="gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <form.Field name="name">
                {(field) => {
                  const errorMessage = field.state.meta.isTouched
                    ? getFirstError(field.state.meta.errors)
                    : null;
                  const isInvalid = Boolean(errorMessage);
                  const inputId = `${formId}-name`;
                  return (
                    <Field data-invalid={isInvalid} className="gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor={inputId}>Name</FieldLabel>
                        {errorMessage && (
                          <span
                            role="alert"
                            className="truncate text-xs font-normal text-destructive"
                          >
                            {errorMessage}
                          </span>
                        )}
                      </div>
                      <Input
                        id={inputId}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="Atlas"
                        aria-invalid={isInvalid}
                        required
                      />
                    </Field>
                  );
                }}
              </form.Field>

              <form.Field name="job">
                {(field) => {
                  const errorMessage = field.state.meta.isTouched
                    ? getFirstError(field.state.meta.errors)
                    : null;
                  const isInvalid = Boolean(errorMessage);
                  const inputId = `${formId}-job`;
                  return (
                    <Field data-invalid={isInvalid} className="gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <FieldLabel htmlFor={inputId}>Role</FieldLabel>
                        {errorMessage && (
                          <span
                            role="alert"
                            className="truncate text-xs font-normal text-destructive"
                          >
                            {errorMessage}
                          </span>
                        )}
                      </div>
                      <Input
                        id={inputId}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="Research Assistant"
                        aria-invalid={isInvalid}
                        required
                      />
                    </Field>
                  );
                }}
              </form.Field>
            </div>

            <form.Field name="description">
              {(field) => {
                const errorMessage = field.state.meta.isTouched
                  ? getFirstError(field.state.meta.errors)
                  : null;
                const isInvalid = Boolean(errorMessage);
                const inputId = `${formId}-description`;
                return (
                  <Field data-invalid={isInvalid} className="gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor={inputId}>Description</FieldLabel>
                      {errorMessage && (
                        <span
                          role="alert"
                          className="truncate text-xs font-normal text-destructive"
                        >
                          {errorMessage}
                        </span>
                      )}
                    </div>
                    <Input
                      id={inputId}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="Optional short summary of what this bot helps with"
                      aria-invalid={isInvalid}
                    />
                  </Field>
                );
              }}
            </form.Field>

            <form.Field name="systemPrompt">
              {(field) => {
                const errorMessage = field.state.meta.isTouched
                  ? getFirstError(field.state.meta.errors)
                  : null;
                const isInvalid = Boolean(errorMessage);
                const inputId = `${formId}-system-prompt`;
                return (
                  <Field data-invalid={isInvalid} className="gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor={inputId}>System prompt</FieldLabel>
                      {errorMessage && (
                        <span
                          role="alert"
                          className="truncate text-xs font-normal text-destructive"
                        >
                          {errorMessage}
                        </span>
                      )}
                    </div>
                    <Textarea
                      id={inputId}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="You are a concise, thoughtful assistant that..."
                      rows={4}
                      className="min-h-24 resize-y"
                      aria-invalid={isInvalid}
                      required
                    />
                  </Field>
                );
              }}
            </form.Field>
          </FieldGroup>

          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {serverError}
            </div>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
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
                  {isSubmitting ? "Creating..." : "Create bot"}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
