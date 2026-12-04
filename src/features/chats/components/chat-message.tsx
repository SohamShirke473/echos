"use client";

import { isReasoningUIPart, isTextUIPart, type UIMessage } from "ai";
import { BrainIcon, SparklesIcon } from "lucide-react";
import { Streamdown } from "streamdown";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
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

type ChatMessageProps = {
  message: UIMessage;
  member: ChatWithMember["member"];
  isStreaming: boolean;
  showHeader: boolean;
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
