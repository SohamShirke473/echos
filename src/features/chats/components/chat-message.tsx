"use client";

import {
  isReasoningUIPart,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
} from "ai";
import {
  BrainIcon,
  CheckIcon,
  FileTextIcon,
  ImageIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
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
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { getBotAvatarSeed } from "@/features/bots/avatar";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import type { ChatWithMember } from "@/features/chats/actions";
import {
  artifactFromToolPart,
  type ChatArtifact,
} from "@/features/chats/components/chat-artifacts";

type ChatMessageProps = {
  message: UIMessage;
  member: ChatWithMember["member"];
  isStreaming: boolean;
  showHeader: boolean;
  onToolApprovalAction: (id: string, approved: boolean) => void;
  onArtifactOpenAction: (artifact: ChatArtifact) => void;
};

function getPartKey(part: UIMessage["parts"][number], index: number) {
  if (part.type === "reasoning" && part.id) {
    return part.id;
  }

  return `${part.type}-${index}`;
}

export function ChatMessage({
  message,
  member,
  isStreaming,
  showHeader,
  onToolApprovalAction,
  onArtifactOpenAction,
}: ChatMessageProps) {
  if (message.role === "user") {
    const text = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("");

    return (
      <Message align="end">
        <MessageContent>
          <Bubble align="end" variant="default">
            <BubbleContent className="rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
              {text}
            </BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    );
  }

  const hasText = message.parts.some(isTextUIPart);
  const hasReasoning = message.parts.some(isReasoningUIPart);
  const lastTextIndex = message.parts.findLastIndex(isTextUIPart);

  return (
    <Message align="start">
      <MessageAvatar className="self-start">
        <BotAvatarImage
          seed={getBotAvatarSeed(member.avatar)}
          className="size-8 rounded-lg"
        />
      </MessageAvatar>
      <MessageContent>
        {showHeader && <MessageHeader>{member.name}</MessageHeader>}
        {message.parts.map((part, index) => {
          if (isTextUIPart(part)) {
            return (
              <Bubble
                key={getPartKey(part, index)}
                align="start"
                variant="ghost"
              >
                <BubbleContent className="text-sm leading-relaxed sm:text-[0.9375rem]">
                  <Streamdown
                    isAnimating={isStreaming && index === lastTextIndex}
                    className="[&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
                  >
                    {part.text}
                  </Streamdown>
                </BubbleContent>
              </Bubble>
            );
          }

          const artifact = artifactFromToolPart(part);
          if (artifact) {
            const isImage = (
              artifact.preview?.contentType ?? artifact.contentType
            ).startsWith("image/");
            const ArtifactIcon = isImage ? ImageIcon : FileTextIcon;

            return (
              <div className="my-2" key={getPartKey(part, index)}>
                <button
                  className="flex max-w-full items-center gap-3 rounded-xl border bg-background px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => onArtifactOpenAction(artifact)}
                  type="button"
                >
                  <ArtifactIcon
                    aria-hidden="true"
                    className="text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {artifact.filename}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      Open preview
                    </span>
                  </span>
                </button>
              </div>
            );
          }

          if (
            isToolUIPart(part) &&
            part.state === "approval-requested" &&
            !part.approval.isAutomatic
          ) {
            const toolName =
              part.type === "dynamic-tool"
                ? part.toolName
                : part.type.slice("tool-".length);
            const details = JSON.stringify(part.input, null, 2);

            return (
              <section
                aria-labelledby={`approval-${part.approval.id}`}
                className="my-2 max-w-xl rounded-xl border bg-card p-4 shadow-sm"
                key={part.toolCallId}
              >
                <div className="flex flex-col gap-1">
                  <h3
                    className="text-sm font-semibold"
                    id={`approval-${part.approval.id}`}
                  >
                    Approve {toolName.replaceAll("_", " ")}?
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {part.approval.requestReason ??
                      "This connected app wants to perform the following action."}
                  </p>
                </div>
                {details && details !== "{}" && (
                  <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-muted/60 p-3 text-xs leading-relaxed whitespace-pre-wrap wrap-break-word">
                    {details}
                  </pre>
                )}
                <div className="mt-4 flex justify-end gap-2">
                  <Button
                    disabled={isStreaming}
                    onClick={() =>
                      onToolApprovalAction(part.approval.id, false)
                    }
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <XIcon aria-hidden="true" data-icon="inline-start" />
                    Deny
                  </Button>
                  <Button
                    disabled={isStreaming}
                    onClick={() => onToolApprovalAction(part.approval.id, true)}
                    size="sm"
                    type="button"
                  >
                    <CheckIcon aria-hidden="true" data-icon="inline-start" />
                    Approve action
                  </Button>
                </div>
              </section>
            );
          }

          if (isReasoningUIPart(part)) {
            const running = part.state === "streaming";

            return (
              <TraceCollapsible key={getPartKey(part, index)}>
                <TraceCollapsibleTrigger>
                  <TraceLine status={running ? "running" : undefined}>
                    <TraceIcon>
                      <BrainIcon />
                    </TraceIcon>
                    <TraceTitle>
                      {running ? "Thinking" : "Thought process"}
                    </TraceTitle>
                  </TraceLine>
                </TraceCollapsibleTrigger>
                <TraceCollapsibleContent>
                  <p className="text-sm leading-relaxed whitespace-pre-wrap">
                    {part.text}
                  </p>
                </TraceCollapsibleContent>
              </TraceCollapsible>
            );
          }

          return null;
        })}
        {!hasText && !hasReasoning && isStreaming && (
          <Trace>
            <TraceLine status="running">
              <TraceIcon>
                <SparklesIcon />
              </TraceIcon>
              <TraceTitle>Thinking</TraceTitle>
            </TraceLine>
          </Trace>
        )}
      </MessageContent>
    </Message>
  );
}
