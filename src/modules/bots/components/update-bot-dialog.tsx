"use client";

import { useForm } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plug, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Bot } from "@/db/schema";
import {
  getBotConnectionsState,
  setBotConnections,
} from "@/modules/connections";
import { updateBot } from "../actions";
import { generateAvatarSeed } from "../avatar";
import { type CreateBotInput, createBotSchema } from "../schema";
import { BotAvatar } from "./bot-avatar";

export type EditableBot = Pick<
  Bot,
  "id" | "name" | "job" | "description" | "systemPrompt" | "avatarSeed"
>;

export interface UpdateBotDialogProps {
  bot: EditableBot | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated?: (bot: Bot) => void;
}

function getBotFormValues(bot: EditableBot | null): CreateBotInput {
  return {
    name: bot?.name ?? "",
    job: bot?.job ?? "",
    description: bot?.description ?? "",
    systemPrompt: bot?.systemPrompt ?? "",
    avatarSeed: bot?.avatarSeed ?? "lunar-echo-404",
  };
}

function getFirstError(
  errors: Array<{ message?: string } | undefined>,
): string | null {
  return errors.find((error) => error?.message)?.message ?? null;
}

export function UpdateBotDialog({
  bot,
  open,
  onOpenChange,
  onUpdated,
}: UpdateBotDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const formId = useId();
  const [activeTab, setActiveTab] = useState<string>("general");
  const [serverError, setServerError] = useState<string | null>(null);
  const [selectedConnectionIds, setSelectedConnectionIds] = useState<string[]>(
    [],
  );
  const [connectionsTouched, setConnectionsTouched] = useState(false);

  const botConnectionsQuery = useQuery({
    queryKey: ["bot-connections-state", bot?.id],
    queryFn: async () => {
      if (!bot) return null;
      const result = await getBotConnectionsState(bot.id);
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
    enabled: open && Boolean(bot),
  });

  useEffect(() => {
    if (botConnectionsQuery.data && !connectionsTouched) {
      setSelectedConnectionIds(botConnectionsQuery.data.assignedConnectionIds);
    }
  }, [botConnectionsQuery.data, connectionsTouched]);

  const form = useForm({
    defaultValues: getBotFormValues(bot),
    validators: {
      onBlur: createBotSchema,
      onSubmit: createBotSchema,
    },
    onSubmit: async ({ value }) => {
      if (!bot) return;
      setServerError(null);
      const result = await updateBot(bot.id, value);

      if (!result.success) {
        setServerError(result.error);
        return;
      }

      if (connectionsTouched) {
        const connResult = await setBotConnections(
          bot.id,
          selectedConnectionIds,
        );
        if (!connResult.success) {
          setServerError(connResult.error);
          return;
        }
        await queryClient.invalidateQueries({
          queryKey: ["bot-connections-state", bot.id],
        });
      }

      onOpenChange(false);
      onUpdated?.(result.data);
      router.refresh();
    },
  });

  useEffect(() => {
    if (open && bot) {
      setServerError(null);
      setActiveTab("general");
      setConnectionsTouched(false);
      form.reset(getBotFormValues(bot));
    }
  }, [open, bot, form]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setServerError(null);
      setConnectionsTouched(false);
    }
    onOpenChange(nextOpen);
  };

  const toggleConnection = (connectionId: string, enabled: boolean) => {
    setConnectionsTouched(true);
    setSelectedConnectionIds((prev) => {
      if (enabled) {
        return prev.includes(connectionId) ? prev : [...prev, connectionId];
      }
      return prev.filter((id) => id !== connectionId);
    });
  };

  const workspaceConnections =
    botConnectionsQuery.data?.workspaceConnections ?? [];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Update bot</DialogTitle>
          <DialogDescription>
            Update your bot&apos;s profile, system prompt, and connected apps.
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
          <Tabs
            value={activeTab}
            onValueChange={(value) => {
              if (typeof value === "string") setActiveTab(value);
            }}
            className="flex flex-col gap-4"
          >
            <TabsList className="w-full">
              <TabsTrigger value="general" className="flex-1">
                General
              </TabsTrigger>
              <TabsTrigger value="connections" className="flex-1">
                Connections
                {selectedConnectionIds.length > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1 h-4 min-w-4 px-1 text-[10px]"
                  >
                    {selectedConnectionIds.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="flex flex-col gap-5">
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
                        alt={
                          name ? `${name} avatar preview` : "Bot avatar preview"
                        }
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
                          <FieldLabel htmlFor={inputId}>
                            System prompt
                          </FieldLabel>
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
            </TabsContent>

            <TabsContent value="connections" className="flex flex-col gap-3">
              <p className="text-xs text-muted-foreground">
                Choose which established workspace connections this bot can
                access via MCP tools during chat.
              </p>

              {botConnectionsQuery.isLoading ? (
                <div className="flex h-48 items-center justify-center">
                  <Spinner className="size-5 text-muted-foreground" />
                </div>
              ) : botConnectionsQuery.isError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {botConnectionsQuery.error instanceof Error
                    ? botConnectionsQuery.error.message
                    : "Failed to load workspace connections"}
                </div>
              ) : workspaceConnections.length === 0 ? (
                <Empty className="border py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Plug />
                    </EmptyMedia>
                    <EmptyTitle>No active workspace connections</EmptyTitle>
                    <EmptyDescription>
                      Connect apps from the sidebar Connections menu (
                      <Kbd className="mx-0.5 text-[10px]">⌘J</Kbd>) first, then
                      enable them here for this bot.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ScrollArea className="max-h-72 pr-3">
                  <div className="flex flex-col gap-2">
                    {workspaceConnections.map((conn) => {
                      const isChecked = selectedConnectionIds.includes(conn.id);
                      return (
                        <div
                          key={conn.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/50 px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {conn.logoUrl ? (
                              // biome-ignore lint/performance/noImgElement: external Composio catalog icons have dynamic origins
                              <img
                                src={conn.logoUrl}
                                alt={`${conn.displayName} icon`}
                                className="size-8 shrink-0 rounded-lg border border-border/60 bg-background object-contain p-1"
                              />
                            ) : (
                              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted text-xs font-medium text-muted-foreground">
                                {conn.displayName.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {conn.displayName}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {conn.toolkitSlug}
                              </p>
                            </div>
                          </div>

                          <Switch
                            checked={isChecked}
                            onCheckedChange={(checked) =>
                              toggleConnection(conn.id, checked)
                            }
                            aria-label={`Allow ${conn.displayName}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </TabsContent>
          </Tabs>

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
                  {isSubmitting ? "Saving..." : "Save changes"}
                </Button>
              )}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
