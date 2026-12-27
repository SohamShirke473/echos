"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolName, isToolUIPart } from "ai";
import {
  AlertCircle,
  ArrowUp,
  Bot as BotIcon,
  Brain,
  Globe,
  History,
  MessageSquarePlus,
  Settings2,
  Square,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { type LinkSafetyConfig, Streamdown } from "streamdown";
import { Badge } from "@/components/ui/badge";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { BotAvatar, UpdateBotDialog } from "@/modules/bots";
import { BotMemoriesDialog } from "@/modules/memories";
import { createChatSession } from "../actions";
import {
  type ActiveMentionQuery,
  extractMentionedBotIds,
  getActiveMentionQuery,
} from "../mentions";
import type {
  ChatBotSummary,
  ChatChannelData,
  ChatUIMessage,
} from "../queries";
import { BrowserReplayPlayer } from "./browser-replay-player";
import { ExternalLinkModal } from "./external-link-modal";
import { GroupAvatar } from "./group-avatar";
import { ManageGroupDialog } from "./manage-group-dialog";
import { MentionMenu } from "./mention-menu";

const MAX_BOT_CHAIN_DEPTH = 3;

const STREAMDOWN_LINK_SAFETY: LinkSafetyConfig = {
  enabled: true,
  renderModal: (props) => <ExternalLinkModal {...props} />,
};

interface QueuedBotTurn {
  botId: string;
  isBotHandoff: boolean;
}

export interface ChatViewProps {
  channel: ChatChannelData;
}

function getMessageText(message: ChatUIMessage): string {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function getMemoryActivityLabels(message: ChatUIMessage): string[] {
  const labels = new Set<string>();
  for (const part of message.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available") {
      continue;
    }
    const name = getToolName(part);
    if (name === "saveMemory") labels.add("Saved to memory");
    else if (name === "updateMemory") labels.add("Updated memory");
    else if (name === "deleteMemory") labels.add("Removed from memory");
  }
  return Array.from(labels);
}

function getWebSearchActivity(message: ChatUIMessage): {
  runningLabel: string | null;
  completedLabels: string[];
} {
  let runningLabel: string | null = null;
  const completed = new Set<string>();

  for (const part of message.parts) {
    if (!isToolUIPart(part)) {
      continue;
    }
    const name = getToolName(part);
    if (
      name !== "webSearch" &&
      name !== "getWebPageContents" &&
      name !== "browserReadPage" &&
      name !== "browserScreenshot" &&
      name !== "runBrowserTask"
    ) {
      continue;
    }

    if (part.state === "output-available") {
      if (name === "webSearch") completed.add("Searched the web");
      else if (name === "getWebPageContents" || name === "browserReadPage") {
        completed.add("Read web page");
      } else if (name === "browserScreenshot") {
        completed.add("Captured screenshot");
      } else if (name === "runBrowserTask") {
        completed.add("Browsed the web");
      }
    } else if (
      part.state === "input-streaming" ||
      part.state === "input-available"
    ) {
      if (name === "webSearch") runningLabel = "Searching the web...";
      else if (name === "getWebPageContents" || name === "browserReadPage") {
        runningLabel = "Reading web page...";
      } else if (name === "browserScreenshot") {
        runningLabel = "Capturing screenshot...";
      } else if (name === "runBrowserTask") {
        runningLabel = "Browsing the web...";
      }
    }
  }

  return {
    runningLabel,
    completedLabels: Array.from(completed),
  };
}

interface MessageScreenshot {
  url: string;
  caption?: string | null;
  imageDataUrl: string;
}

function getBrowserScreenshots(message: ChatUIMessage): MessageScreenshot[] {
  const shots: MessageScreenshot[] = [];

  for (const part of message.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available") {
      continue;
    }
    const name = getToolName(part);
    const output = part.output as Record<string, unknown> | null | undefined;
    if (!output || typeof output !== "object") {
      continue;
    }

    if (
      name === "browserScreenshot" &&
      typeof output.imageDataUrl === "string" &&
      output.imageDataUrl.startsWith("data:image/")
    ) {
      shots.push({
        url: typeof output.url === "string" ? output.url : "",
        caption: typeof output.caption === "string" ? output.caption : null,
        imageDataUrl: output.imageDataUrl,
      });
    } else if (name === "runBrowserTask" && Array.isArray(output.screenshots)) {
      for (const item of output.screenshots) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).imageDataUrl === "string" &&
          ((item as Record<string, unknown>).imageDataUrl as string).startsWith(
            "data:image/",
          )
        ) {
          const rec = item as Record<string, unknown>;
          shots.push({
            url: typeof rec.url === "string" ? rec.url : "",
            caption: typeof rec.caption === "string" ? rec.caption : null,
            imageDataUrl: rec.imageDataUrl as string,
          });
        }
      }
    }
  }

  return shots;
}

interface MessageBrowserRecording {
  sessionId: string;
  recordingToken: string | null;
  finalUrl?: string | null;
}

function getBrowserRecordings(
  message: ChatUIMessage,
): MessageBrowserRecording[] {
  const recordings: MessageBrowserRecording[] = [];
  const seen = new Set<string>();

  for (const part of message.parts) {
    if (!isToolUIPart(part) || part.state !== "output-available") {
      continue;
    }
    if (getToolName(part) !== "runBrowserTask") {
      continue;
    }
    const output = part.output as Record<string, unknown> | null | undefined;
    if (
      output &&
      typeof output === "object" &&
      typeof output.sessionId === "string" &&
      output.sessionId.length > 0 &&
      !seen.has(output.sessionId)
    ) {
      seen.add(output.sessionId);
      recordings.push({
        sessionId: output.sessionId,
        recordingToken:
          typeof output.recordingToken === "string"
            ? output.recordingToken
            : null,
        finalUrl: typeof output.finalUrl === "string" ? output.finalUrl : null,
      });
    }
  }

  return recordings;
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function AssistantAvatar({ bot }: { bot: ChatBotSummary | null }) {
  if (!bot) {
    return (
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground ring-1 ring-border/60">
        <BotIcon className="size-4" />
      </span>
    );
  }

  return (
    <BotAvatar
      seed={bot.avatarSeed}
      size={32}
      alt={`${bot.name} avatar`}
      className="rounded-xl"
    />
  );
}

export function ChatView({ channel }: ChatViewProps) {
  const router = useRouter();
  const isGroup = channel.type === "group";
  const hasActiveBots = channel.bots.length > 0;

  const [input, setInput] = useState("");
  const [creatingSession, setCreatingSession] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [memoriesOpen, setMemoriesOpen] = useState(false);
  const [botSettingsOpen, setBotSettingsOpen] = useState(false);
  const [activeMention, setActiveMention] = useState<ActiveMentionQuery | null>(
    null,
  );
  const [mentionIndex, setMentionIndex] = useState(0);
  const [activeResponderBotId, setActiveResponderBotId] = useState<
    string | null
  >(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const channelRef = useRef(channel);
  channelRef.current = channel;

  const pendingQueueRef = useRef<QueuedBotTurn[]>([]);
  const botHopsRef = useRef(0);
  const abortedRef = useRef(false);
  const activeResponderBotIdRef = useRef<string | null>(null);
  const sendMessageRef = useRef<
    ReturnType<typeof useChat<ChatUIMessage>>["sendMessage"] | null
  >(null);
  const setMessagesRef = useRef<
    ReturnType<typeof useChat<ChatUIMessage>>["setMessages"] | null
  >(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest({ messages: outgoingMessages, body }) {
          const payload = (body ?? {}) as Record<string, unknown>;
          const lastMessage = outgoingMessages.at(-1);
          const isBotHandoff =
            Boolean(payload.responderBotId) && lastMessage?.role !== "user";

          return {
            body: {
              ...payload,
              channelId: channel.id,
              ...(channel.activeSessionId
                ? { sessionId: channel.activeSessionId }
                : {}),
              ...(lastMessage && !isBotHandoff ? { message: lastMessage } : {}),
            },
          };
        },
      }),
    [channel.id, channel.activeSessionId],
  );

  const handleNewSession = async () => {
    if (creatingSession) return;
    setCreatingSession(true);
    try {
      const result = await createChatSession(channel.id);
      if (result.success) {
        router.push(
          `/dashboard/chat/${channel.id}?sessionId=${result.data.id}`,
        );
      }
    } finally {
      setCreatingSession(false);
    }
  };

  const { messages, setMessages, sendMessage, status, stop, error } =
    useChat<ChatUIMessage>({
      id: channel.activeSessionId
        ? `${channel.id}:${channel.activeSessionId}`
        : channel.id,
      messages: channel.messages,
      transport,
      onFinish: ({ message, isAbort, isError }) => {
        if (isAbort || isError || abortedRef.current) {
          pendingQueueRef.current = [];
          activeResponderBotIdRef.current = null;
          setActiveResponderBotId(null);
          return;
        }

        const currentChannel = channelRef.current;
        if (currentChannel.type === "group") {
          const finishedBotId =
            message.metadata?.senderBotId ?? activeResponderBotIdRef.current;

          if (botHopsRef.current < MAX_BOT_CHAIN_DEPTH) {
            const taggedBotIds = extractMentionedBotIds(
              getMessageText(message),
              currentChannel.bots,
              { excludeBotId: finishedBotId ?? undefined },
            );

            for (const botId of taggedBotIds) {
              if (botHopsRef.current >= MAX_BOT_CHAIN_DEPTH) {
                break;
              }
              if (
                pendingQueueRef.current.some((item) => item.botId === botId)
              ) {
                continue;
              }
              botHopsRef.current += 1;
              pendingQueueRef.current.push({ botId, isBotHandoff: true });
            }
          }

          const nextTurn = pendingQueueRef.current.shift();
          if (nextTurn && sendMessageRef.current) {
            activeResponderBotIdRef.current = nextTurn.botId;
            setActiveResponderBotId(nextTurn.botId);

            const isFinalTurn =
              botHopsRef.current >= MAX_BOT_CHAIN_DEPTH &&
              pendingQueueRef.current.length === 0;
            const channelId = currentChannel.id;

            setMessagesRef.current?.((prev) => [
              ...prev,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                parts: [],
                metadata: { senderBotId: nextTurn.botId },
              },
            ]);

            queueMicrotask(() => {
              if (abortedRef.current) {
                return;
              }
              void sendMessageRef.current?.(undefined, {
                body: {
                  channelId,
                  responderBotId: nextTurn.botId,
                  isFinalTurn,
                },
              });
            });
            return;
          }
        }

        activeResponderBotIdRef.current = null;
        setActiveResponderBotId(null);
      },
      onError: () => {
        pendingQueueRef.current = [];
        activeResponderBotIdRef.current = null;
        setActiveResponderBotId(null);
        setMessagesRef.current?.((prev) =>
          prev.filter(
            (msg) => !(msg.role === "assistant" && msg.parts.length === 0),
          ),
        );
      },
    });

  sendMessageRef.current = sendMessage;
  setMessagesRef.current = setMessages;

  const isBusy =
    status === "submitted" ||
    status === "streaming" ||
    pendingQueueRef.current.length > 0;
  const isStreaming = status === "streaming";
  const lastMessage = messages.at(-1);
  const isWaitingForNextBot =
    status === "submitted" &&
    lastMessage?.role === "assistant" &&
    getMessageText(lastMessage).length > 0 &&
    Boolean(
      activeResponderBotId &&
        lastMessage.metadata?.senderBotId !== activeResponderBotId,
    );
  const showStandaloneThinking =
    ((status === "submitted" || status === "streaming") &&
      (!lastMessage || lastMessage.role === "user")) ||
    isWaitingForNextBot;

  const filteredMentionBots = useMemo(() => {
    if (!isGroup || !activeMention) {
      return [];
    }
    const q = activeMention.query.trim().toLowerCase();
    return channel.bots.filter(
      (bot) =>
        bot.name.toLowerCase().includes(q) || bot.job.toLowerCase().includes(q),
    );
  }, [isGroup, activeMention, channel.bots]);

  const mentionMenuOpen = Boolean(
    isGroup && activeMention && filteredMentionBots.length > 0,
  );

  const syncMentionState = (value: string, cursorPos: number | null) => {
    if (!isGroup || cursorPos === null) {
      setActiveMention(null);
      return;
    }
    const query = getActiveMentionQuery(value, cursorPos);
    setActiveMention(query);
    setMentionIndex(0);
  };

  const handleSelectMention = (bot: ChatBotSummary) => {
    if (!activeMention) {
      return;
    }

    const before = input.slice(0, activeMention.startIndex);
    const after = input.slice(activeMention.endIndex);
    const inserted = `@${bot.name} `;
    const nextValue = `${before}${inserted}${after}`;
    const nextCursor = before.length + inserted.length;

    setInput(nextValue);
    setActiveMention(null);
    setMentionIndex(0);

    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const handleStop = () => {
    abortedRef.current = true;
    pendingQueueRef.current = [];
    activeResponderBotIdRef.current = null;
    setActiveResponderBotId(null);
    stop();
    setMessages((prev) =>
      prev.filter(
        (msg) => !(msg.role === "assistant" && msg.parts.length === 0),
      ),
    );
  };

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy || !hasActiveBots) {
      return;
    }

    abortedRef.current = false;
    botHopsRef.current = 0;
    pendingQueueRef.current = [];
    setActiveMention(null);
    setInput("");

    if (isGroup) {
      const mentionedBotIds = extractMentionedBotIds(trimmed, channel.bots);
      const fallbackBotId = channel.defaultBotId ?? channel.bots[0]?.id ?? null;
      const initialTargets =
        mentionedBotIds.length > 0
          ? mentionedBotIds
          : fallbackBotId
            ? [fallbackBotId]
            : [];

      const [firstBotId, ...restBotIds] = initialTargets;
      if (!firstBotId) {
        return;
      }

      pendingQueueRef.current = restBotIds.map((botId) => ({
        botId,
        isBotHandoff: false,
      }));
      activeResponderBotIdRef.current = firstBotId;
      setActiveResponderBotId(firstBotId);

      void sendMessage(
        { text: trimmed },
        {
          body: {
            channelId: channel.id,
            mentionedBotIds,
            responderBotId: firstBotId,
            isFinalTurn: false,
          },
        },
      );
    } else {
      const dmBotId = channel.bot?.id ?? null;
      activeResponderBotIdRef.current = dmBotId;
      setActiveResponderBotId(dmBotId);

      void sendMessage(
        { text: trimmed },
        {
          body: {
            channelId: channel.id,
          },
        },
      );
    }

    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionMenuOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentionBots.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex(
          (prev) =>
            (prev - 1 + filteredMentionBots.length) %
            filteredMentionBots.length,
        );
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        const selected = filteredMentionBots[mentionIndex];
        if (selected) {
          handleSelectMention(selected);
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setActiveMention(null);
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const resolveMessageBot = (
    message: ChatUIMessage,
    isLastMessage: boolean,
  ): ChatBotSummary | null => {
    const senderBotId = message.metadata?.senderBotId;
    if (senderBotId && channel.botLookup[senderBotId]) {
      return channel.botLookup[senderBotId] ?? null;
    }
    if (
      isLastMessage &&
      activeResponderBotId &&
      channel.botLookup[activeResponderBotId]
    ) {
      return channel.botLookup[activeResponderBotId] ?? null;
    }
    if (!isGroup) {
      return channel.bot;
    }
    return null;
  };

  const thinkingBot: ChatBotSummary | null =
    (activeResponderBotId ? channel.botLookup[activeResponderBotId] : null) ??
    channel.bot ??
    channel.bots[0] ??
    null;

  const groupTitle = channel.name ?? "Untitled Group";
  const groupSubtitle =
    channel.bots.length > 0
      ? channel.bots.map((bot) => bot.name).join(", ")
      : "No active bots";

  return (
    <>
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center gap-3 border-b border-border/60 px-6 py-3">
          {isGroup ? (
            <GroupAvatar bots={channel.bots} size={32} maxVisible={3} />
          ) : channel.bot ? (
            <BotAvatar
              seed={channel.bot.avatarSeed}
              size={36}
              alt={`${channel.bot.name} avatar`}
              className="rounded-xl"
            />
          ) : null}

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold">
              {isGroup ? groupTitle : (channel.bot?.name ?? "Chat")}
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              {isGroup ? groupSubtitle : (channel.bot?.job ?? "")}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Chat sessions"
                    title="Chat sessions"
                  />
                }
              >
                <History className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Sessions</DropdownMenuLabel>
                  <DropdownMenuItem
                    disabled={creatingSession}
                    onClick={() => void handleNewSession()}
                  >
                    <MessageSquarePlus className="size-4" />
                    <span>New chat session</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                {channel.sessions.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      {channel.sessions.map((session) => (
                        <DropdownMenuItem
                          key={session.id}
                          onClick={() =>
                            router.push(
                              `/dashboard/chat/${channel.id}?sessionId=${session.id}`,
                            )
                          }
                        >
                          <div className="flex min-w-0 flex-1 flex-col">
                            <span
                              className={`truncate text-xs ${
                                session.id === channel.activeSessionId
                                  ? "font-semibold"
                                  : "font-normal"
                              }`}
                            >
                              {session.title ?? "New chat"}
                            </span>
                            {session.hasSummary && (
                              <span className="text-[11px] text-muted-foreground">
                                Compacted context
                              </span>
                            )}
                          </div>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={creatingSession}
              onClick={() => void handleNewSession()}
              aria-label="New chat session"
              title="New chat session"
            >
              <MessageSquarePlus className="size-4" />
            </Button>

            {isGroup ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setManageOpen(true)}
                aria-label="Group settings"
                title="Group settings"
              >
                <Settings2 className="size-4" />
              </Button>
            ) : channel.bot ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMemoriesOpen(true)}
                  aria-label="Bot memories"
                  title="Bot memories"
                >
                  <Brain className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setBotSettingsOpen(true)}
                  aria-label="Bot settings"
                  title="Bot settings"
                >
                  <Settings2 className="size-4" />
                </Button>
              </>
            ) : null}
          </div>
        </header>

        <MessageScrollerProvider autoScroll>
          <MessageScroller className="min-h-0 flex-1">
            <MessageScrollerViewport className="px-4 py-6 sm:px-6">
              <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6">
                {messages.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
                    {isGroup ? (
                      <>
                        <GroupAvatar
                          bots={channel.bots}
                          size={48}
                          maxVisible={4}
                          className="mb-4"
                        />
                        <h2 className="text-lg font-semibold tracking-tight">
                          {groupTitle}
                        </h2>
                        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                          {channel.bots.map((bot) => (
                            <Badge key={bot.id} variant="secondary">
                              @{bot.name}
                            </Badge>
                          ))}
                        </div>
                        <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                          {hasActiveBots
                            ? `Type @ to mention one or more bots, or send a message for ${channel.bot?.name ?? channel.bots[0]?.name} to reply.`
                            : "Add a bot in group settings to start chatting."}
                        </p>
                      </>
                    ) : channel.bot ? (
                      <>
                        <BotAvatar
                          seed={channel.bot.avatarSeed}
                          animated
                          size={56}
                          alt={`${channel.bot.name} avatar`}
                          className="mb-4 rounded-2xl shadow-xs"
                        />
                        <h2 className="text-lg font-semibold tracking-tight">
                          {channel.bot.name}
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {channel.bot.job}
                        </p>
                        {channel.bot.description && (
                          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground/80">
                            {channel.bot.description}
                          </p>
                        )}
                      </>
                    ) : null}
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const isUser = message.role === "user";
                    const isLastMessage = index === messages.length - 1;
                    const text = getMessageText(message);
                    const memoryLabels = isUser
                      ? []
                      : getMemoryActivityLabels(message);
                    const webSearchActivity = isUser
                      ? { runningLabel: null, completedLabels: [] }
                      : getWebSearchActivity(message);
                    const screenshots = isUser
                      ? []
                      : getBrowserScreenshots(message);
                    const recordings = isUser
                      ? []
                      : getBrowserRecordings(message);
                    const isAssistantWaiting =
                      !isUser &&
                      isLastMessage &&
                      (status === "submitted" || status === "streaming") &&
                      text.length === 0 &&
                      screenshots.length === 0 &&
                      recordings.length === 0;

                    if (
                      !text &&
                      memoryLabels.length === 0 &&
                      webSearchActivity.completedLabels.length === 0 &&
                      screenshots.length === 0 &&
                      recordings.length === 0 &&
                      !isAssistantWaiting
                    ) {
                      return null;
                    }

                    const senderBot = isUser
                      ? null
                      : resolveMessageBot(message, isLastMessage);

                    return (
                      <MessageScrollerItem key={message.id}>
                        <Message align={isUser ? "end" : "start"}>
                          {!isUser && (
                            <MessageAvatar className="self-start rounded-xl bg-transparent">
                              <AssistantAvatar bot={senderBot} />
                            </MessageAvatar>
                          )}
                          <MessageContent>
                            {!isUser && (
                              <MessageHeader className="gap-2 px-0">
                                <span className="font-semibold text-foreground">
                                  {senderBot?.name ?? "Former bot"}
                                </span>
                                {isGroup && senderBot?.job && (
                                  <span className="text-[11px] font-normal text-muted-foreground/80">
                                    {senderBot.job}
                                  </span>
                                )}
                              </MessageHeader>
                            )}
                            {isUser ? (
                              <Bubble variant="default" align="end">
                                <BubbleContent className="whitespace-pre-wrap">
                                  {text}
                                </BubbleContent>
                              </Bubble>
                            ) : isAssistantWaiting ? (
                              <div className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
                                <Spinner className="size-3.5" />
                                <span>
                                  {webSearchActivity.runningLabel ??
                                    "Thinking..."}
                                </span>
                              </div>
                            ) : (
                              <>
                                {(memoryLabels.length > 0 ||
                                  webSearchActivity.completedLabels.length >
                                    0) && (
                                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                                    {webSearchActivity.completedLabels.map(
                                      (label) => (
                                        <span
                                          key={label}
                                          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                                        >
                                          <Globe className="size-3" />
                                          {label}
                                        </span>
                                      ),
                                    )}
                                    {memoryLabels.map((label) => (
                                      <span
                                        key={label}
                                        className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                                      >
                                        <Brain className="size-3" />
                                        {label}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {recordings.length > 0 && (
                                  <div className="mb-2 flex flex-col gap-2">
                                    {recordings.map((rec) => (
                                      <BrowserReplayPlayer
                                        key={`${message.id}-rec-${rec.sessionId}`}
                                        sessionId={rec.sessionId}
                                        recordingToken={rec.recordingToken}
                                        finalUrl={rec.finalUrl}
                                      />
                                    ))}
                                  </div>
                                )}
                                {screenshots.length > 0 && (
                                  <div className="mb-2 flex flex-col gap-2">
                                    {screenshots.map((shot, shotIndex) => (
                                      <figure
                                        key={`${message.id}-shot-${shotIndex}`}
                                        className="overflow-hidden rounded-xl border border-border/60 bg-muted/30"
                                      >
                                        {/* biome-ignore lint/performance/noImgElement: renders inline data:image/jpeg base64 screenshots */}
                                        <img
                                          src={shot.imageDataUrl}
                                          alt={
                                            shot.caption ||
                                            `Screenshot of ${shot.url || "web page"}`
                                          }
                                          className="max-h-96 w-full object-contain bg-background"
                                        />
                                        {(shot.caption || shot.url) && (
                                          <figcaption className="flex items-center justify-between gap-2 border-t border-border/50 px-3 py-1.5 text-[11px] text-muted-foreground">
                                            <span className="truncate">
                                              {shot.caption || shot.url}
                                            </span>
                                            {shot.url &&
                                              isSafeHttpUrl(shot.url) && (
                                                <a
                                                  href={shot.url}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="shrink-0 underline underline-offset-2 hover:text-foreground"
                                                >
                                                  Open
                                                </a>
                                              )}
                                          </figcaption>
                                        )}
                                      </figure>
                                    ))}
                                  </div>
                                )}
                                {text && (
                                  <Bubble variant="ghost" align="start">
                                    <BubbleContent className="w-full">
                                      <Streamdown
                                        animated
                                        isAnimating={
                                          isStreaming && isLastMessage
                                        }
                                        linkSafety={STREAMDOWN_LINK_SAFETY}
                                      >
                                        {text}
                                      </Streamdown>
                                    </BubbleContent>
                                  </Bubble>
                                )}
                              </>
                            )}
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })
                )}

                {showStandaloneThinking && (
                  <MessageScrollerItem>
                    <Message align="start">
                      <MessageAvatar className="self-start rounded-xl bg-transparent">
                        <AssistantAvatar bot={thinkingBot} />
                      </MessageAvatar>
                      <MessageContent>
                        <MessageHeader className="px-0">
                          {thinkingBot?.name ?? "Bot"}
                        </MessageHeader>
                        <div className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
                          <Spinner className="size-3.5" />
                          <span>Thinking...</span>
                        </div>
                      </MessageContent>
                    </Message>
                  </MessageScrollerItem>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>

            <MessageScrollerButton direction="end" />
          </MessageScroller>
        </MessageScrollerProvider>

        <div className="shrink-0 bg-background px-4 pt-2 pb-5 sm:px-6">
          <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-2">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <AlertCircle className="size-3.5 shrink-0" />
                <span>
                  {error.message || "Something went wrong. Please try again."}
                </span>
              </div>
            )}

            {mentionMenuOpen && (
              <MentionMenu
                bots={filteredMentionBots}
                selectedIndex={mentionIndex}
                onSelect={handleSelectMention}
                onHover={setMentionIndex}
              />
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 rounded-3xl border border-border/70 bg-muted/30 px-2.5 py-2 shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
            >
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => {
                  const nextVal = event.target.value;
                  setInput(nextVal);
                  syncMentionState(nextVal, event.target.selectionStart);
                }}
                onClick={(event) => {
                  syncMentionState(
                    event.currentTarget.value,
                    event.currentTarget.selectionStart,
                  );
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  !hasActiveBots
                    ? "Add a bot in group settings to send messages..."
                    : isGroup
                      ? `Message ${groupTitle} (use @ to mention a bot)...`
                      : `Message ${channel.bot?.name ?? "bot"}...`
                }
                rows={1}
                className="max-h-44 min-h-11 flex-1 resize-none border-0 bg-transparent px-3 py-2.5 text-base leading-6 shadow-none focus-visible:ring-0 md:text-sm"
                disabled={!hasActiveBots || status === "submitted"}
              />

              {isBusy ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  onClick={handleStop}
                  className="my-1 size-9 shrink-0 rounded-full"
                  aria-label="Stop generating"
                  title="Stop generating"
                >
                  <Square className="size-3.5 fill-current" />
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  disabled={!hasActiveBots || !input.trim()}
                  className="my-1 size-9 shrink-0 rounded-full"
                  aria-label="Send message"
                  title="Send message"
                >
                  <ArrowUp className="size-4" />
                </Button>
              )}
            </form>
          </div>
        </div>
      </div>

      {isGroup && (
        <ManageGroupDialog
          open={manageOpen}
          onOpenChange={setManageOpen}
          channelId={channel.id}
          initialName={groupTitle}
          initialBotIds={channel.bots.map((bot) => bot.id)}
          initialDefaultBotId={channel.defaultBotId}
          availableBots={channel.availableBots}
        />
      )}

      {!isGroup && channel.bot && (
        <>
          <BotMemoriesDialog
            bot={channel.bot}
            open={memoriesOpen}
            onOpenChange={setMemoriesOpen}
          />
          <UpdateBotDialog
            bot={channel.bot}
            open={botSettingsOpen}
            onOpenChange={setBotSettingsOpen}
          />
        </>
      )}
    </>
  );
}
