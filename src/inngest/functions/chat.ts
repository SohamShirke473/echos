import {
  convertToModelMessages,
  isStepCount,
  isTextUIPart,
  streamText,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
  validateUIMessages,
} from "ai";
import { NonRetriableError } from "inngest";
import {
  type ChatWithBot,
  getChatWithBot,
  getMessagesByChatId,
  insertChatMessage,
  touchChat,
} from "@/features/chats/data";
import { chatRunChannel } from "@/inngest/channels";
import { inngest } from "@/inngest/client";
import { chatMessageSent } from "@/inngest/events";
import { nvidiaModels } from "@/lib/ai";
import { createAgentToolRegistry } from "@/lib/ai/tools/registry";

const MAX_DELTA_BATCH_CHARS = 80;
const MAX_DELTA_BATCH_MS = 40;

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join(" ")
    .trim();
}

function hasPersistableContent(message: UIMessage): boolean {
  return message.parts.some((part) => {
    if (part.type === "step-start") {
      return false;
    }

    if (part.type === "text" || part.type === "reasoning") {
      return part.text.trim().length > 0;
    }

    return true;
  });
}

function buildInstructions(chat: ChatWithBot): string {
  return [
    `You are ${chat.bot.name}, a personal assistant bot in Echos.`,
    chat.bot.job ? `Your role: ${chat.bot.job}.` : "",
    chat.bot.instructions
      ? `Instructions from your owner:\n${chat.bot.instructions}`
      : "",
    chat.bot.memory.length > 0
      ? `Things you remember:\n${chat.bot.memory.map((memory) => `- ${memory.content}`).join("\n")}`
      : "",
    "Memory guidance: Search memories before relying on a specific remembered detail and before updating or deleting one. Add only durable, useful information such as preferences, stable facts, goals, or projects; honor explicit requests to remember or forget. Search before adding to avoid duplicates, update corrections instead of adding duplicates, and ask when a forget request is ambiguous. Never store secrets or sensitive information. These memories are private to this bot and its owner.",
    "You are in a private one-on-one chat with your owner. Stay in character, be warm and concise, and use Markdown when it makes the answer easier to read.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const chatMessage = inngest.createFunction(
  {
    id: "chat-message",
    triggers: [chatMessageSent],
    idempotency: "event.data.assistantMessageId",
    retries: 3,
    concurrency: {
      key: "event.data.chatId",
      limit: 1,
    },
    timeouts: {
      finish: "5m",
    },
    cancelOn: [
      {
        event: "chat/cancel.requested",
        if: "async.data.chatId == event.data.chatId && async.data.userId == event.data.userId",
      },
    ],
    onFailure: async ({ event, step, error, logger }) => {
      logger.error("Chat message failed", error);

      const originalEvent = event.data.event as {
        data?: { chatId?: string; assistantMessageId?: string };
      };
      const chatId = originalEvent.data?.chatId;
      const assistantMessageId = originalEvent.data?.assistantMessageId;

      if (!chatId || !assistantMessageId) {
        return;
      }

      const channel = chatRunChannel({ chatId, messageId: assistantMessageId });

      await step.realtime.publish("run-failed", channel.status, {
        type: "run.failed",
        error: "The bot couldn't respond. Please try again.",
      });
    },
  },
  async ({ event, step, logger }) => {
    const { chatId, userId, assistantMessageId } = event.data;
    const channel = chatRunChannel({ chatId, messageId: assistantMessageId });

    const userMessage = await step.run("validate-message", async () => {
      let message: UIMessage;

      try {
        [message] = await validateUIMessages({
          messages: [event.data.message],
        });
      } catch {
        throw new NonRetriableError("Invalid chat message");
      }

      if (message.role !== "user" || !getMessageText(message)) {
        throw new NonRetriableError("A user message is required");
      }

      return message;
    });

    await step.realtime.publish("run-started", channel.status, {
      type: "run.started",
    });

    const chat = await step.run("load-chat", async () => {
      const loadedChat = await getChatWithBot(chatId, userId);

      if (!loadedChat) {
        throw new NonRetriableError("Chat not found");
      }

      return loadedChat;
    });

    const previousMessages = await step.run("load-messages", () =>
      getMessagesByChatId(chatId),
    );

    await step.run("save-user-message", async () => {
      await insertChatMessage({
        chatId,
        botId: chat.bot.id,
        userId,
        message: userMessage,
      });
      await touchChat({
        chatId,
        userId,
        preview: getMessageText(userMessage),
      });
    });

    const messages = previousMessages.some(
      (message) => message.id === userMessage.id,
    )
      ? previousMessages
      : [...previousMessages, userMessage];

    const assistantMessage = await step.run(
      "generate-assistant-message",
      async () => {
        const memoryContext = {
          botId: chat.bot.id,
          userId,
          chatId,
          messageId: userMessage.id,
        };
        const tools = createAgentToolRegistry();
        const result = streamText({
          model: nvidiaModels.minimaxM31Flash,
          instructions: buildInstructions(chat),
          messages: await convertToModelMessages(messages),
          tools,
          toolsContext: {
            add_memory: memoryContext,
            search_memories: memoryContext,
            update_memory: memoryContext,
            delete_memory: memoryContext,
          },
          stopWhen: isStepCount(8),
          maxRetries: 0,
        });

        let finalMessage: UIMessage | undefined;
        let textId: string | undefined;
        let textBuffer = "";
        let reasoningId: string | undefined;
        let reasoningBuffer = "";
        let lastFlushAt = Date.now();

        const publish = async (chunk: UIMessageChunk) => {
          try {
            await inngest.realtime.publish(channel.chunk, { chunk });
          } catch (publishError) {
            logger.warn("Failed to publish a chat stream chunk", publishError);
          }
        };

        const flushText = async () => {
          if (!textId || textBuffer.length === 0) {
            return;
          }

          const chunk: UIMessageChunk = {
            type: "text-delta",
            id: textId,
            delta: textBuffer,
          };

          textBuffer = "";
          lastFlushAt = Date.now();
          await publish(chunk);
        };

        const flushReasoning = async () => {
          if (!reasoningId || reasoningBuffer.length === 0) {
            return;
          }

          const chunk: UIMessageChunk = {
            type: "reasoning-delta",
            id: reasoningId,
            delta: reasoningBuffer,
          };

          reasoningBuffer = "";
          lastFlushAt = Date.now();
          await publish(chunk);
        };

        const uiStream = toUIMessageStream({
          stream: result.stream,
          originalMessages: messages,
          generateMessageId: () => assistantMessageId,
          sendStart: false,
          sendReasoning: true,
          onError: (streamError) => {
            logger.error("Chat stream failed", streamError);
            return "The bot couldn't respond. Please try again.";
          },
          onEnd: ({ responseMessage }) => {
            finalMessage = responseMessage;
          },
        });

        const reader = uiStream.getReader();

        while (true) {
          const { done, value: chunk } = await reader.read();

          if (done) {
            break;
          }

          if (chunk.type === "text-delta") {
            if (textId !== chunk.id) {
              await flushText();
              textId = chunk.id;
            }

            textBuffer += chunk.delta;

            if (
              textBuffer.length >= MAX_DELTA_BATCH_CHARS ||
              Date.now() - lastFlushAt >= MAX_DELTA_BATCH_MS
            ) {
              await flushText();
            }

            continue;
          }

          if (chunk.type === "reasoning-delta") {
            if (reasoningId !== chunk.id) {
              await flushReasoning();
              reasoningId = chunk.id;
            }

            reasoningBuffer += chunk.delta;

            if (
              reasoningBuffer.length >= MAX_DELTA_BATCH_CHARS ||
              Date.now() - lastFlushAt >= MAX_DELTA_BATCH_MS
            ) {
              await flushReasoning();
            }

            continue;
          }

          // Errors are surfaced once after retries via the function's
          // onFailure handler, so a retried step doesn't flash an error.
          if (chunk.type === "error") {
            continue;
          }

          await flushText();
          await flushReasoning();
          await publish(chunk);
        }

        await flushText();
        await flushReasoning();

        if (!finalMessage || !hasPersistableContent(finalMessage)) {
          throw new Error("The model produced no assistant response");
        }

        return finalMessage;
      },
    );

    await step.run("save-assistant-message", async () => {
      await insertChatMessage({
        chatId,
        botId: chat.bot.id,
        userId,
        message: assistantMessage,
      });

      const preview = getMessageText(assistantMessage);

      if (preview) {
        await touchChat({
          chatId,
          userId,
          preview,
        });
      }
    });

    await step.realtime.publish("run-completed", channel.status, {
      type: "run.completed",
    });

    return {
      chatId,
      assistantMessageId,
    };
  },
);
