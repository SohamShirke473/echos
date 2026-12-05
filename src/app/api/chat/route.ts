import { auth } from "@clerk/nextjs/server";
import {
  createUIMessageStream,
  createUIMessageStreamResponse,
  isTextUIPart,
  isToolUIPart,
  type UIMessage,
  type UIMessageChunk,
  validateUIMessages,
} from "ai";
import { subscribe } from "inngest/realtime";
import { nanoid } from "nanoid";
import { getChatWithBot } from "@/features/chats/data";
import { chatIdSchema } from "@/features/chats/schema";
import { type ChatRunStatus, chatRunChannel } from "@/inngest/channels";
import { inngest } from "@/inngest/client";
import { chatMessageSent } from "@/inngest/events";

export const maxDuration = 300;

const STREAM_TIMEOUT_MS = 5.5 * 60 * 1000;

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join(" ")
    .trim();
}

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return new Response("Unauthorized", { status: 401 });
  }

  let body: { chatId?: unknown; message?: unknown };

  try {
    body = await request.json();
  } catch {
    return new Response("Invalid request body", { status: 400 });
  }

  const parsedChatId = chatIdSchema.safeParse(body.chatId);

  if (!parsedChatId.success) {
    return new Response("Invalid chat id", { status: 400 });
  }

  const chat = await getChatWithBot(parsedChatId.data, userId);

  if (!chat) {
    return new Response("Chat not found", { status: 404 });
  }

  let incomingMessage: UIMessage;

  try {
    [incomingMessage] = await validateUIMessages({
      messages: [body.message as UIMessage],
    });
  } catch {
    return new Response("Invalid message", { status: 400 });
  }

  if (incomingMessage.role === "user") {
    if (!getMessageText(incomingMessage)) {
      return new Response("A user message is required", { status: 400 });
    }
  } else if (
    incomingMessage.role !== "assistant" ||
    !incomingMessage.parts.some(
      (part) =>
        isToolUIPart(part) &&
        part.state === "approval-responded" &&
        part.approval.isAutomatic !== true,
    )
  ) {
    return new Response("A user message or tool approval is required", {
      status: 400,
    });
  }

  const assistantMessageId = nanoid();
  const channel = chatRunChannel({
    chatId: chat.id,
    messageId: assistantMessageId,
  });

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({ type: "start", messageId: assistantMessageId });

      let closeSubscription: (() => void) | undefined;
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      let resolveAbort: (() => void) | undefined;
      let finished = false;
      let clientAborted = false;
      let timedOut = false;
      let finishChunk: UIMessageChunk | undefined;

      const abortPromise = new Promise<"aborted">((resolve) => {
        resolveAbort = () => resolve("aborted");

        if (request.signal.aborted) {
          resolveAbort();
          return;
        }

        request.signal.addEventListener("abort", resolveAbort, { once: true });
      });

      const timeoutPromise = new Promise<"timeout">((resolve) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          resolve("timeout");
        }, STREAM_TIMEOUT_MS);
      });

      try {
        const subscription = await subscribe({
          app: inngest,
          channel,
          topics: ["chunk", "status"] as const,
        });

        closeSubscription = () => subscription.close("chat route finished");

        if (request.signal.aborted) {
          clientAborted = true;
          return;
        }

        const reader = subscription.getJsonStream().getReader();

        await inngest.send(
          chatMessageSent.create(
            {
              chatId: chat.id,
              userId,
              assistantMessageId,
              message: incomingMessage,
            },
            { id: `chat-message-${assistantMessageId}` },
          ),
        );

        while (true) {
          const next = await Promise.race([
            reader.read(),
            abortPromise,
            timeoutPromise,
          ]);

          if (next === "aborted") {
            clientAborted = true;
            break;
          }

          if (next === "timeout") {
            break;
          }

          const { done, value: message } = next;

          if (done) {
            break;
          }

          if (message.topic === "chunk") {
            const chunk = message.data as { chunk: UIMessageChunk };

            // Wait for the run to persist the assistant message before
            // completing the UI stream, so a refetch can't race the save.
            if (chunk.chunk.type === "finish") {
              finishChunk = chunk.chunk;
              continue;
            }

            writer.write(chunk.chunk);

            continue;
          }

          if (message.topic !== "status") {
            continue;
          }

          const status = message.data as ChatRunStatus;

          if (status.type === "run.failed") {
            writer.write({
              type: "error",
              errorText: status.error ?? "The bot couldn't respond.",
            });
            writer.write({ type: "finish" });
            finished = true;
            break;
          }

          if (status.type === "run.cancelled") {
            writer.write({ type: "abort" });
            finished = true;
            break;
          }

          if (status.type === "run.completed") {
            writer.write(finishChunk ?? { type: "finish" });
            finished = true;
            break;
          }
        }

        if (clientAborted || timedOut) {
          try {
            await reader.cancel("chat route stopped reading");
          } catch {
            // The subscription is closed in the finally block.
          }
        }

        reader.releaseLock();

        if (clientAborted) {
          return;
        }

        if (!finished) {
          writer.write({
            type: "error",
            errorText: timedOut
              ? "The bot took too long to respond. Please try again."
              : "The connection to the bot closed before the response finished.",
          });
          writer.write({ type: "finish" });
        }
      } catch (error) {
        if (clientAborted || request.signal.aborted) {
          return;
        }

        console.error("Chat stream failed", error);
        writer.write({
          type: "error",
          errorText: "The bot couldn't respond. Please try again.",
        });
        writer.write({ type: "finish" });
      } finally {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }

        if (resolveAbort) {
          request.signal.removeEventListener("abort", resolveAbort);
        }

        closeSubscription?.();
      }
    },
    onError: (error) => {
      console.error("Chat UI stream failed", error);
      return "The bot couldn't respond. Please try again.";
    },
  });

  return createUIMessageStreamResponse({ stream });
}
