"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, Shuffle } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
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
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import { useBotMutations } from "@/features/bots/hooks/use-bot-mutations";
import { type BotFormValues, botFormSchema } from "@/features/bots/schema";

const templates = [
  {
    label: "Research assistant",
    name: "Atlas",
    job: "Research assistant",
    instructions:
      "Find credible sources, compare perspectives, and summarize the key takeaways with links.",
  },
  {
    label: "Code reviewer",
    name: "Patch",
    job: "Code reviewer",
    instructions:
      "Review changes for correctness, security, and maintainability. Explain each finding and suggest a focused fix.",
  },
  {
    label: "Writing editor",
    name: "Quill",
    job: "Writing editor",
    instructions:
      "Tighten prose without changing its voice. Explain each edit briefly and flag anything ambiguous.",
  },
  {
    label: "Tutor",
    name: "Sage",
    job: "Tutor",
    instructions:
      "Teach step by step, ask helpful questions, and adapt explanations to what I already understand.",
  },
] satisfies Array<
  Pick<BotFormValues, "name" | "job" | "instructions"> & { label: string }
>;

const initialValues: BotFormValues = {
  name: "",
  job: "",
  avatar: 1,
  instructions: "",
};

type BotDialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
};

export function BotDialog({
  open: controlledOpen,
  onOpenChange,
  trigger,
}: BotDialogProps = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { create } = useBotMutations();
  const form = useForm<BotFormValues>({
    resolver: zodResolver(botFormSchema),
    defaultValues: initialValues,
  });
  const avatarId = form.watch("avatar");

  useEffect(() => {
    if (!open) {
      return;
    }

    form.reset({ ...initialValues, avatar: getRandomBotAvatarId() });
    setSelectedTemplate(null);
    setActionError(null);
  }, [open, form]);

  function setOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) {
      setInternalOpen(nextOpen);
    }

    onOpenChange?.(nextOpen);
  }

  function chooseTemplate(template: (typeof templates)[number]) {
    form.setValue("name", template.name, { shouldValidate: true });
    form.setValue("job", template.job, { shouldValidate: true });
    form.setValue("instructions", template.instructions, {
      shouldValidate: true,
    });
    setSelectedTemplate(template.label);
    setActionError(null);
  }

  async function onSubmit(values: BotFormValues) {
    setActionError(null);

    try {
      const result = await create.mutateAsync(values);

      if (!result.success) {
        setActionError(result.error);
        return;
      }

      setOpen(false);
      form.reset(initialValues);
      setSelectedTemplate(null);
    } catch {
      setActionError(
        "We couldn’t create your bot. Check your connection and try again.",
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger === undefined ? (
        <DialogTrigger
          render={
            <Button
              variant="ghost"
              size="lg"
              className="dashboard-create-button h-10 w-48 justify-center rounded-full bg-background px-4 hover:bg-background"
            />
          }
        >
          <Plus aria-hidden="true" data-icon="inline-start" />
          Create a new bot
        </DialogTrigger>
      ) : (
        trigger
      )}
      <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="px-6 pt-6 pb-4 text-left">
          <DialogTitle className="text-xl font-semibold tracking-tight">
            New bot
          </DialogTitle>
          <DialogDescription className="text-base">
            Give it a face, a name, and a job to do.
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <div className="flex flex-col gap-6 overflow-y-auto px-6 pt-2 pb-6">
            <section
              aria-labelledby="bot-examples-label"
              className="flex flex-col gap-3"
            >
              <h3
                id="bot-examples-label"
                className="text-sm font-medium text-muted-foreground"
              >
                Start with an example
              </h3>
              <div className="flex flex-wrap gap-2">
                {templates.map((template) => (
                  <Button
                    key={template.label}
                    type="button"
                    size="sm"
                    variant={
                      selectedTemplate === template.label
                        ? "secondary"
                        : "outline"
                    }
                    aria-pressed={selectedTemplate === template.label}
                    className="rounded-full"
                    onClick={() => chooseTemplate(template)}
                  >
                    {template.label}
                  </Button>
                ))}
              </div>
            </section>

            <section
              aria-labelledby="bot-face-label"
              className="flex items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-muted">
                  <BotAvatarImage
                    seed={getBotAvatarSeed(avatarId ?? initialValues.avatar)}
                    className="size-12 rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <h3 id="bot-face-label" className="text-sm font-medium">
                    Face
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Shuffle until you find one you like.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 rounded-full"
                onClick={() =>
                  form.setValue("avatar", getRandomBotAvatarId(avatarId), {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                <Shuffle aria-hidden="true" data-icon="inline-start" />
                Shuffle
              </Button>
            </section>

            <FieldGroup className="gap-5">
              <Controller
                control={form.control}
                name="name"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="bot-name">Name</FieldLabel>
                    <Input
                      {...field}
                      id="bot-name"
                      autoComplete="off"
                      maxLength={60}
                      placeholder="e.g. Antonio"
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
                    <FieldLabel htmlFor="bot-job">Job</FieldLabel>
                    <Input
                      {...field}
                      id="bot-job"
                      autoComplete="off"
                      maxLength={120}
                      placeholder="e.g. Writing editor"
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
                    <FieldLabel htmlFor="bot-instructions">
                      Instructions
                      <span className="font-normal text-muted-foreground">
                        Optional
                      </span>
                    </FieldLabel>
                    <Textarea
                      {...field}
                      value={field.value ?? ""}
                      id="bot-instructions"
                      className="min-h-28 resize-y"
                      maxLength={2000}
                      placeholder="Tighten prose without changing its voice. Explain each edit briefly and flag anything ambiguous."
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldDescription>
                      Add optional guidance for how your bot should respond.
                    </FieldDescription>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />
            </FieldGroup>

            {actionError && (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            )}
          </div>

          <DialogFooter className="mx-0 mb-0 rounded-none px-6 py-4">
            <DialogClose
              render={
                <Button
                  type="button"
                  variant="outline"
                  disabled={form.formState.isSubmitting}
                />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    data-icon="inline-start"
                  />
                  Creating…
                </>
              ) : (
                "Create bot"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
