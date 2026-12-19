"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { AlertCircle, ArrowUp, Square } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Streamdown } from "streamdown";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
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
import { BotAvatar } from "@/modules/bots";
import type { ChatChannelData } from "../queries";

export interface ChatViewProps {
  channel: ChatChannelData;
}

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

export function ChatView({ channel }: ChatViewProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: {
          channelId: channel.id,
        },
      }),
    [channel.id],
  );

  const { messages, sendMessage, status, stop, error } = useChat({
    id: channel.id,
    messages: channel.messages,
    transport,
  });

  const isBusy = status === "submitted" || status === "streaming";
  const isStreaming = status === "streaming";
  const lastMessage = messages.at(-1);
  const showStandaloneThinking =
    isBusy && (!lastMessage || lastMessage.role === "user");

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isBusy) {
      return;
    }
    sendMessage({ text: trimmed });
    setInput("");
    textareaRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-3 border-b border-border/60 px-6 py-3">
        <BotAvatar
          seed={channel.bot.avatarSeed}
          size={36}
          alt={`${channel.bot.name} avatar`}
          className="rounded-xl"
        />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold">{channel.bot.name}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {channel.bot.job}
          </p>
        </div>
      </header>

      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport className="px-4 py-6 sm:px-6">
            <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6">
              {messages.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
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
                </div>
              ) : (
                messages.map((message, index) => {
                  const isUser = message.role === "user";
                  const isLastMessage = index === messages.length - 1;
                  const text = getMessageText(message);
                  const isAssistantWaiting =
                    !isUser && isLastMessage && isBusy && text.length === 0;

                  if (!text && !isAssistantWaiting) {
                    return null;
                  }

                  return (
                    <MessageScrollerItem key={message.id}>
                      <Message align={isUser ? "end" : "start"}>
                        {!isUser && (
                          <MessageAvatar className="self-start rounded-xl bg-transparent">
                            <BotAvatar
                              seed={channel.bot.avatarSeed}
                              size={32}
                              alt={`${channel.bot.name} avatar`}
                              className="rounded-xl"
                            />
                          </MessageAvatar>
                        )}
                        <MessageContent>
                          {!isUser && (
                            <MessageHeader className="px-0">
                              {channel.bot.name}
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
                              <span>Thinking...</span>
                            </div>
                          ) : (
                            <Bubble variant="ghost" align="start">
                              <BubbleContent className="w-full">
                                <Streamdown
                                  animated
                                  isAnimating={isStreaming && isLastMessage}
                                >
                                  {text}
                                </Streamdown>
                              </BubbleContent>
                            </Bubble>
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
                      <BotAvatar
                        seed={channel.bot.avatarSeed}
                        size={32}
                        alt={`${channel.bot.name} avatar`}
                        className="rounded-xl"
                      />
                    </MessageAvatar>
                    <MessageContent>
                      <MessageHeader className="px-0">
                        {channel.bot.name}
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
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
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

          <form
            onSubmit={handleSubmit}
            className="flex items-end gap-2 rounded-3xl border border-border/70 bg-muted/30 px-2.5 py-2 shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
          >
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Message ${channel.bot.name}...`}
              rows={1}
              className="max-h-44 min-h-11 flex-1 resize-none border-0 bg-transparent px-3 py-2.5 text-base leading-6 shadow-none focus-visible:ring-0 md:text-sm"
              disabled={status === "submitted"}
            />

            {isBusy ? (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                onClick={stop}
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
                disabled={!input.trim()}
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
  );
}
