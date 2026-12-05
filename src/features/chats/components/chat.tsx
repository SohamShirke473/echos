"use client";

import { useChat } from "@ai-sdk/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type UIMessage,
} from "ai";
import { SparklesIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Message,
  MessageAvatar,
  MessageContent,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { getBotAvatarSeed } from "@/features/bots/avatar";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import type { ChatWithMember } from "@/features/chats/actions";
import { ChatArtifactViewer } from "@/features/chats/components/chat-artifact-viewer";
import {
  type ChatArtifact,
  getChatArtifacts,
} from "@/features/chats/components/chat-artifacts";
import { ChatComposer } from "@/features/chats/components/chat-composer";
import { ChatMessage } from "@/features/chats/components/chat-message";
import { chatQueryKeys } from "@/features/chats/queries";

type ChatProps = {
  chat: ChatWithMember;
  initialMessages: UIMessage[];
};

function ChatEmptyState({ chat }: { chat: ChatWithMember }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 py-8">
      <Empty className="border-0 p-0">
        <EmptyHeader className="max-w-md gap-3">
          <EmptyMedia className="mb-0">
            <div className="dashboard-avatar-tile flex size-20 items-center justify-center rounded-2xl bg-card">
              <BotAvatarImage
                seed={getBotAvatarSeed(chat.member.avatar)}
                className="size-14 rounded-xl"
              />
            </div>
          </EmptyMedia>
          <EmptyTitle
            role="heading"
            aria-level={2}
            className="text-[1.75rem] leading-9 font-semibold tracking-tight"
          >
            Say hello to {chat.member.name}
          </EmptyTitle>
          <EmptyDescription className="text-base leading-relaxed">
            {chat.member.name} is your {chat.member.job.toLowerCase()}. Ask
            anything to get the conversation started.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  );
}

function ThinkingMessage({ chat }: { chat: ChatWithMember }) {
  return (
    <Message align="start">
      <MessageAvatar className="self-start">
        <BotAvatarImage
          seed={getBotAvatarSeed(chat.member.avatar)}
          className="size-8 rounded-lg"
        />
      </MessageAvatar>
      <MessageContent>
        <Trace>
          <TraceLine status="running">
            <TraceIcon>
              <SparklesIcon />
            </TraceIcon>
            <TraceTitle>Thinking</TraceTitle>
          </TraceLine>
        </Trace>
      </MessageContent>
    </Message>
  );
}

export function Chat({ chat, initialMessages }: ChatProps) {
  const queryClient = useQueryClient();
  const {
    messages,
    sendMessage,
    addToolApprovalResponse,
    status,
    error,
    stop,
    clearError,
  } = useChat({
    id: chat.id,
    messages: initialMessages,
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({
        messages: currentMessages,
        messageId,
      }) => ({
        body: {
          chatId: chat.id,
          message:
            currentMessages.find((message) => message.id === messageId) ??
            currentMessages[currentMessages.length - 1],
        },
      }),
    }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: () => {
      void queryClient.invalidateQueries({ queryKey: chatQueryKeys.all });
    },
  });

  const artifacts = useMemo(() => getChatArtifacts(messages), [messages]);
  const [selectedArtifact, setSelectedArtifact] = useState<ChatArtifact | null>(
    null,
  );
  const latestArtifact = artifacts.at(-1);
  const lastObservedArtifactId = useRef(latestArtifact?.id ?? null);

  useEffect(() => {
    if (
      !latestArtifact ||
      lastObservedArtifactId.current === latestArtifact.id
    ) {
      return;
    }
    lastObservedArtifactId.current = latestArtifact.id;
    setSelectedArtifact(latestArtifact);
  }, [latestArtifact]);

  const handleSend = useCallback(
    (text: string) => {
      void sendMessage({ text });
    },
    [sendMessage],
  );

  const handleStop = useCallback(() => {
    const lastMessage = messages.at(-1);
    const assistantMessageId =
      lastMessage?.role === "assistant" ? lastMessage.id : undefined;

    stop();

    void fetch("/api/chat/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chatId: chat.id,
        assistantMessageId,
      }),
    }).catch(() => {
      // The local stream is already stopped; cancellation is best effort.
    });
  }, [chat.id, messages, stop]);

  const isBusy = status === "submitted" || status === "streaming";
  const lastMessage = messages.at(-1);
  const showThinkingPlaceholder = isBusy && lastMessage?.role !== "assistant";

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {messages.length === 0 ? (
          <ChatEmptyState chat={chat} />
        ) : (
          <MessageScrollerProvider autoScroll defaultScrollPosition="end">
            <MessageScroller className="min-h-0 flex-1">
              <MessageScrollerViewport
                aria-label={`Conversation with ${chat.member.name}`}
              >
                <MessageScrollerContent
                  aria-busy={isBusy}
                  className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6"
                >
                  {messages.map((message, index) => (
                    <MessageScrollerItem
                      key={message.id}
                      messageId={message.id}
                      scrollAnchor={message.role === "user"}
                    >
                      <ChatMessage
                        message={message}
                        member={chat.member}
                        isStreaming={
                          isBusy &&
                          index === messages.length - 1 &&
                          message.role === "assistant"
                        }
                        showHeader={
                          message.role === "assistant" &&
                          messages[index - 1]?.role !== "assistant"
                        }
                        onToolApprovalAction={(id, approved) =>
                          void addToolApprovalResponse({ id, approved })
                        }
                        onArtifactOpenAction={setSelectedArtifact}
                      />
                    </MessageScrollerItem>
                  ))}
                  {showThinkingPlaceholder && (
                    <MessageScrollerItem messageId="thinking">
                      <ThinkingMessage chat={chat} />
                    </MessageScrollerItem>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        )}

        <ChatComposer
          botName={chat.member.name}
          status={status}
          error={error}
          onSend={handleSend}
          onStop={handleStop}
          onClearError={clearError}
        />
      </div>
      <ChatArtifactViewer
        artifact={selectedArtifact}
        artifacts={artifacts}
        onCloseAction={() => setSelectedArtifact(null)}
        onSelectArtifactAction={setSelectedArtifact}
      />
    </div>
  );
}
