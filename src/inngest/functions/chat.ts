import { createHash } from "node:crypto";
import {
  convertToModelMessages,
  isStepCount,
  isTextUIPart,
  isToolUIPart,
  streamText,
  type ToolSet,
  toUIMessageStream,
  type UIMessage,
  type UIMessageChunk,
  validateUIMessages,
} from "ai";
import { NonRetriableError } from "inngest";
import {
  type ChatWithBot,
  claimChatToolExecution,
  getChatMessageById,
  getChatWithBot,
  getMessagesByChatId,
  insertChatMessage,
  touchChat,
  updateChatMessagePartsIfUnchanged,
} from "@/features/chats/data";
import { getActiveBotConnections } from "@/features/integrations/data";
import { getBotComposioTools } from "@/features/integrations/runtime";
import { chatRunChannel } from "@/inngest/channels";
import { inngest } from "@/inngest/client";
import { chatMessageSent } from "@/inngest/events";
import { nvidiaModels } from "@/lib/ai";
import { createAgentToolRegistry } from "@/lib/ai/tools/registry";
import { env } from "@/lib/env";
import { dispatchSandboxTool } from "@/lib/sandbox/dispatch";
import { createSandboxTools } from "@/lib/sandbox/tools";

const MAX_DELTA_BATCH_CHARS = 80;
const MAX_DELTA_BATCH_MS = 40;

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join(" ")
    .trim();
}

type ApprovalDecision = {
  toolCallId: string;
  approved: boolean;
};

function getApprovalDecisions(
  message: UIMessage,
): Map<string, ApprovalDecision> {
  const decisions = new Map<string, ApprovalDecision>();

  for (const part of message.parts) {
    if (
      !isToolUIPart(part) ||
      part.state !== "approval-responded" ||
      part.approval.isAutomatic === true
    ) {
      continue;
    }

    if (decisions.has(part.approval.id)) {
      return new Map();
    }

    decisions.set(part.approval.id, {
      toolCallId: part.toolCallId,
      approved: part.approval.approved,
    });
  }

  return decisions;
}

function decisionsMatchMessage(
  decisions: Map<string, ApprovalDecision>,
  message: UIMessage,
): boolean {
  const expected = new Map<
    string,
    { toolCallId: string; approved?: boolean }
  >();

  for (const part of message.parts) {
    if (!isToolUIPart(part)) {
      continue;
    }

    if (
      part.state === "approval-requested" ||
      (part.state === "approval-responded" && !part.approval.isAutomatic)
    ) {
      expected.set(part.approval.id, {
        toolCallId: part.toolCallId,
        ...(part.state === "approval-responded"
          ? { approved: part.approval.approved }
          : {}),
      });
    }
  }

  if (decisions.size !== expected.size) {
    return false;
  }

  for (const [approvalId, expectedDecision] of expected) {
    const decision = decisions.get(approvalId);

    if (
      !decision ||
      decision.toolCallId !== expectedDecision.toolCallId ||
      (expectedDecision.approved !== undefined &&
        decision.approved !== expectedDecision.approved)
    ) {
      return false;
    }
  }

  return true;
}

async function applyApprovalDecisions({
  chatId,
  userId,
  submitted,
}: {
  chatId: string;
  userId: string;
  submitted: UIMessage;
}): Promise<UIMessage> {
  if (submitted.role !== "assistant") {
    throw new NonRetriableError("A tool approval response is required");
  }

  const decisions = getApprovalDecisions(submitted);
  const current = await getChatMessageById({
    chatId,
    userId,
    messageId: submitted.id,
  });

  if (
    !current ||
    current.role !== "assistant" ||
    decisions.size === 0 ||
    !decisionsMatchMessage(decisions, current)
  ) {
    throw new NonRetriableError("Tool approval is invalid or already handled");
  }

  const hasPendingApprovals = current.parts.some(
    (part) => isToolUIPart(part) && part.state === "approval-requested",
  );

  if (!hasPendingApprovals) {
    return current;
  }

  const updated: UIMessage = {
    ...current,
    parts: current.parts.map((part) => {
      if (!isToolUIPart(part) || part.state !== "approval-requested") {
        return part;
      }

      const decision = decisions.get(part.approval.id);

      if (!decision) {
        return part;
      }

      return {
        ...part,
        state: "approval-responded",
        approval: {
          ...part.approval,
          id: part.approval.id,
          approved: decision.approved,
        },
      };
    }),
  };

  const updatedOnce = await updateChatMessagePartsIfUnchanged({
    chatId,
    userId,
    current,
    updated,
  });

  if (updatedOnce) {
    return updated;
  }

  const latest = await getChatMessageById({
    chatId,
    userId,
    messageId: submitted.id,
  });

  if (
    latest?.role === "assistant" &&
    !latest.parts.some(
      (part) => isToolUIPart(part) && part.state === "approval-requested",
    ) &&
    decisionsMatchMessage(decisions, latest)
  ) {
    return latest;
  }

  throw new NonRetriableError("Tool approval is invalid or already handled");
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

function buildInstructions(
  chat: ChatWithBot,
  appNames: string[],
  sandboxToolsAvailable: boolean,
): string {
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
    sandboxToolsAvailable
      ? "Sandbox guidance: call sandbox_prepare before any workspace or desktop operation. Request desktop capability only when the task needs GUI interaction. Shell commands run in an isolated workspace with internet access disabled by default. Read or modify only files in that workspace; never use the shell or desktop to send, post, purchase, submit, or otherwise mutate an external service. Those actions require a connected-app tool and its explicit owner approval. Publish only final files the owner asks to receive. If a tool reports an uncertain outcome, do not repeat it automatically."
      : "Sandbox tools are not available in this chat. Do not claim to run commands, inspect files, or interact with a desktop.",
    "When an owner denies an app action, do not retry or perform an equivalent action. Clearly say it was not performed.",
    appNames.length > 0
      ? `Connected apps available to you: ${appNames.join(", ")}. Use their tools when the owner asks for something that needs them. Confirm before sending, posting, or deleting anything on the owner’s behalf.`
      : "",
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

    const incomingMessage = await step.run("validate-message", async () => {
      let message: UIMessage;

      try {
        [message] = await validateUIMessages({
          messages: [event.data.message],
        });
      } catch {
        throw new NonRetriableError("Invalid chat message");
      }

      if (message.role === "user") {
        if (!getMessageText(message)) {
          throw new NonRetriableError("A user message is required");
        }

        return message;
      }

      return applyApprovalDecisions({ chatId, userId, submitted: message });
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

    if (incomingMessage.role === "user") {
      await step.run("save-user-message", async () => {
        await insertChatMessage({
          chatId,
          botId: chat.bot.id,
          userId,
          message: incomingMessage,
        });
        await touchChat({
          chatId,
          userId,
          preview: getMessageText(incomingMessage),
        });
      });
    }

    const appConnections = await step.run("load-app-connections", () =>
      getActiveBotConnections(chat.bot.id, userId),
    );

    const messages = previousMessages.some(
      (message) => message.id === incomingMessage.id,
    )
      ? previousMessages
      : [...previousMessages, incomingMessage];

    const assistantMessage = await step.run(
      "generate-assistant-message",
      async () => {
        const memoryContext = {
          botId: chat.bot.id,
          userId,
          chatId,
          messageId: incomingMessage.id,
        };
        let availableApps = appConnections;
        let composioTools: ToolSet = {};

        if (appConnections.length > 0) {
          try {
            composioTools = await getBotComposioTools({
              botId: chat.bot.id,
              userId,
              connections: appConnections,
            });
          } catch (toolError) {
            logger.error("Failed to load connected app tools", toolError);
            availableApps = [];
          }
        }

        const approvedCalls = new Map<string, string>();

        for (const message of messages) {
          if (message.role !== "assistant") {
            continue;
          }

          for (const part of message.parts) {
            if (
              isToolUIPart(part) &&
              part.state === "approval-responded" &&
              part.approval.approved === true
            ) {
              approvedCalls.set(part.toolCallId, message.id);
            }
          }
        }

        const guardedComposioTools = Object.fromEntries(
          Object.entries(composioTools).map(([name, composioTool]) => {
            const execute = composioTool.execute;

            if (typeof execute !== "function") {
              return [name, composioTool];
            }

            return [
              name,
              {
                ...composioTool,
                execute: async (
                  input: unknown,
                  options: { toolCallId: string },
                ) => {
                  const approvalMessageId = approvedCalls.get(
                    options.toolCallId,
                  );

                  if (approvalMessageId) {
                    const claimed = await claimChatToolExecution({
                      chatId,
                      userId,
                      messageId: approvalMessageId,
                      toolCallId: options.toolCallId,
                    });

                    if (!claimed) {
                      throw new Error(
                        "This approved app action has already started and will not be repeated.",
                      );
                    }
                  }

                  return execute(input as never, options as never);
                },
              },
            ];
          }),
        ) as ToolSet;
        const sandboxToolsAvailable =
          env.SANDBOX_ENABLED === "true" && chat.bot.sandboxToolsEnabled;
        const sandboxTools = sandboxToolsAvailable
          ? createSandboxTools({
              chatId,
              userId,
              dispatch: ({ operation, input, toolCallId }) =>
                dispatchSandboxTool({
                  chatId,
                  userId,
                  botId: chat.bot.id,
                  assistantMessageId,
                  toolCallId,
                  operation,
                  input,
                }),
            })
          : {};
        const tools = createAgentToolRegistry(
          guardedComposioTools,
          sandboxTools,
        );
        const result = streamText({
          model: nvidiaModels.minimaxM31Flash,
          instructions: buildInstructions(
            chat,
            availableApps.map((connection) => connection.toolkitName),
            sandboxToolsAvailable,
          ),
          messages: await convertToModelMessages(messages),
          tools,
          toolApproval: ({ toolCall }) =>
            Object.hasOwn(composioTools, toolCall.toolName)
              ? "user-approval"
              : undefined,
          experimental_toolApprovalSecret: createHash("sha256")
            .update("echos:tool-approval:v1:")
            .update(env.CLERK_SECRET_KEY)
            .digest(),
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
