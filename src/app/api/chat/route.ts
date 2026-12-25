import { google } from "@ai-sdk/google";
import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { auth } from "@clerk/nextjs/server";
import {
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStreamResponse,
  isStepCount,
  isToolUIPart,
  streamText,
  toUIMessageStream,
} from "ai";
import { and, asc, eq, sql } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { botConnections, channels, connections, messages } from "@/db/schema";
import "@/env";
import { createBrowserTools, isBrowserEnabled } from "@/modules/browser";
import {
  type ChatMessageMetadata,
  type ChatUIMessage,
  extractMentionedBotIds,
} from "@/modules/chat";
import { createBotMcpSession } from "@/modules/connections/server";
import {
  createMemoryTools,
  searchMemoriesForBot,
} from "@/modules/memories/server";
import { createWebSearchTools, isWebSearchEnabled } from "@/modules/search";

export const maxDuration = 120;

const DEFAULT_MODEL = "gemini-3.1-flash-lite";

const channelIdSchema = z.uuid();

const generateMessageId = createIdGenerator({
  prefix: "msg",
  size: 16,
});

const incomingTextPartSchema = z.object({
  type: z.literal("text"),
  text: z.string().max(32_000),
});

const incomingUserMessageSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  role: z.literal("user"),
  parts: z.array(incomingTextPartSchema).min(1).max(20),
});

const incomingMessageEnvelopeSchema = z
  .object({
    role: z.enum(["user", "assistant", "system"]),
    parts: z.array(z.unknown()).max(200),
  })
  .passthrough();

const chatRequestSchema = z.object({
  id: z.string().optional(),
  channelId: z.string().optional(),
  messages: z.array(incomingMessageEnvelopeSchema).min(1).max(500),
  mentionedBotIds: z.array(z.uuid()).optional(),
  responderBotId: z.uuid().optional(),
  isFinalTurn: z.boolean().optional(),
});

function getTextFromParts(parts: ChatUIMessage["parts"]): string {
  return parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function getSafeChatErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const statusCode =
      "statusCode" in error && typeof error.statusCode === "number"
        ? error.statusCode
        : "status" in error && typeof error.status === "number"
          ? error.status
          : undefined;

    if (statusCode === 429) {
      return "Rate limit reached. Please wait a moment and try again.";
    }
    if (statusCode === 503 || statusCode === 502 || statusCode === 504) {
      return "The AI service is temporarily unavailable. Please try again.";
    }
    if (statusCode === 401 || statusCode === 403) {
      return "AI provider authentication failed. Check server API key configuration.";
    }
    if (statusCode === 404) {
      return `Model "${DEFAULT_MODEL}" was not found or is unavailable.`;
    }
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    const msg = error.message.trim();
    if (/quota|rate limit|resource_exhausted/i.test(msg)) {
      return "Rate limit or quota reached. Please wait a moment and try again.";
    }
    if (/timeout|timed out|aborted/i.test(msg)) {
      return "The request timed out. Please try again.";
    }
    return msg.slice(0, 240);
  }

  return "An error occurred while generating a response.";
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid chat request" }, { status: 400 });
  }

  const rawChannelId = parsed.data.channelId ?? parsed.data.id;
  const parsedChannelId = channelIdSchema.safeParse(rawChannelId);
  if (!parsedChannelId.success) {
    return Response.json({ error: "Invalid channel ID" }, { status: 400 });
  }

  const channel = await db.query.channels.findFirst({
    where: {
      id: parsedChannelId.data,
      ownerId: userId,
    },
    with: {
      defaultBot: true,
      bots: true,
    },
  });

  if (!channel) {
    return Response.json({ error: "Channel not found" }, { status: 404 });
  }

  const activeBots = channel.bots.filter((bot) => !bot.isArchived);
  const activeBotMap = new Map(activeBots.map((bot) => [bot.id, bot]));

  let respondingBot =
    channel.defaultBot && !channel.defaultBot.isArchived
      ? channel.defaultBot
      : null;

  if (channel.type === "dm") {
    if (!respondingBot) {
      return Response.json({ error: "Channel not found" }, { status: 404 });
    }
  } else {
    if (parsed.data.responderBotId) {
      const requested = activeBotMap.get(parsed.data.responderBotId) ?? null;
      if (!requested) {
        return Response.json(
          { error: "Requested bot is not in this group" },
          { status: 400 },
        );
      }
      respondingBot = requested;
    } else if (parsed.data.mentionedBotIds?.length) {
      const firstMentioned = parsed.data.mentionedBotIds
        .map((id) => activeBotMap.get(id))
        .find((bot) => bot !== undefined);
      respondingBot = firstMentioned ?? respondingBot ?? activeBots[0] ?? null;
    } else {
      respondingBot =
        (respondingBot && activeBotMap.has(respondingBot.id)
          ? respondingBot
          : null) ??
        activeBots[0] ??
        null;
    }

    if (!respondingBot) {
      return Response.json(
        { error: "Add at least one active bot to this group to chat" },
        { status: 400 },
      );
    }
  }

  const nonEmptyIncoming = parsed.data.messages.filter(
    (msg) => !(msg.role === "assistant" && msg.parts.length === 0),
  );
  const latestIncoming = nonEmptyIncoming.at(-1);

  if (latestIncoming?.role === "user") {
    const parsedUser = incomingUserMessageSchema.safeParse(latestIncoming);
    if (!parsedUser.success) {
      return Response.json({ error: "Invalid user message" }, { status: 400 });
    }

    const userText = getTextFromParts(parsedUser.data.parts);
    if (!userText.trim()) {
      return Response.json({ error: "Invalid user message" }, { status: 400 });
    }

    const parsedMentionIds =
      channel.type === "group"
        ? extractMentionedBotIds(userText, activeBots)
        : [];
    const clientMentionIds = (parsed.data.mentionedBotIds ?? []).filter((id) =>
      activeBotMap.has(id),
    );
    const mentionedBotIds =
      parsedMentionIds.length > 0 ? parsedMentionIds : clientMentionIds;

    await db.transaction(async (tx) => {
      await tx
        .select({ id: channels.id })
        .from(channels)
        .where(eq(channels.id, channel.id))
        .for("update");

      const requestedId = parsedUser.data.id;
      const existing = requestedId
        ? await tx.query.messages.findFirst({
            where: { id: requestedId },
            columns: { id: true, channelId: true },
          })
        : null;

      if (existing?.channelId === channel.id) {
        return;
      }

      const messageId =
        requestedId && !existing ? requestedId : generateMessageId();

      const [posRow] = await tx
        .select({
          maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
        })
        .from(messages)
        .where(eq(messages.channelId, channel.id));

      const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

      await tx
        .insert(messages)
        .values({
          id: messageId,
          channelId: channel.id,
          position: nextPosition,
          role: "user",
          senderUserId: userId,
          senderBotId: null,
          parts: parsedUser.data.parts,
          mentionedBotIds,
          metadata: null,
        })
        .onConflictDoNothing();

      await tx
        .update(channels)
        .set({ updatedAt: new Date() })
        .where(eq(channels.id, channel.id));
    });
  }

  const storedRows = await db
    .select({
      id: messages.id,
      role: messages.role,
      parts: messages.parts,
      senderBotId: messages.senderBotId,
      metadata: messages.metadata,
    })
    .from(messages)
    .where(eq(messages.channelId, channel.id))
    .orderBy(asc(messages.position));

  const authoritativeMessages: ChatUIMessage[] = storedRows.map((row) => {
    const existingMeta =
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as ChatMessageMetadata)
        : {};

    return {
      id: row.id,
      role: row.role,
      parts: row.parts,
      metadata: {
        ...existingMeta,
        ...(row.senderBotId ? { senderBotId: row.senderBotId } : {}),
      },
    };
  });

  if (authoritativeMessages.length === 0) {
    return Response.json(
      { error: "No messages to respond to" },
      { status: 400 },
    );
  }

  const botNameById = new Map<string, string>();
  for (const bot of channel.bots) {
    botNameById.set(bot.id, bot.name);
  }
  if (channel.defaultBot) {
    botNameById.set(channel.defaultBot.id, channel.defaultBot.name);
  }

  let instructions = respondingBot.systemPrompt;
  let messagesForModel: ChatUIMessage[] = authoritativeMessages;

  if (channel.type === "group") {
    const otherBots = activeBots.filter((bot) => bot.id !== respondingBot.id);
    const memberList =
      otherBots.length > 0
        ? otherBots.map((bot) => `@${bot.name} (${bot.job})`).join(", ")
        : "none";
    const handoffInstruction = parsed.data.isFinalTurn
      ? "This is the final response in this turn. Wrap up cleanly and do not @mention any other bots."
      : "You may tag another bot with @BotName only when you genuinely want them to chime in or respond next. Never tag yourself.";

    instructions = [
      `You are ${respondingBot.name} (${respondingBot.job}) participating in a group chat named "${channel.name ?? "Group"}".`,
      `Other bots in this group: ${memberList}.`,
      `${handoffInstruction} Do not prefix your response with your own name.`,
      "",
      respondingBot.systemPrompt,
    ].join("\n");

    messagesForModel = authoritativeMessages.map((msg) => {
      if (msg.role !== "assistant") {
        return msg;
      }

      const senderBotId = msg.metadata?.senderBotId;
      if (senderBotId === respondingBot.id) {
        return msg;
      }

      const speakerName =
        (senderBotId ? botNameById.get(senderBotId) : null) ?? "Another bot";
      const text = getTextFromParts(msg.parts);

      return {
        ...msg,
        role: "user",
        parts: [{ type: "text", text: `[${speakerName}]: ${text}` }],
      };
    });
  }

  const latestUserMessage = [...authoritativeMessages]
    .reverse()
    .find((msg) => msg.role === "user");
  const latestUserText = latestUserMessage
    ? getTextFromParts(latestUserMessage.parts)
    : "";

  let retrievedMemories: Awaited<ReturnType<typeof searchMemoriesForBot>> = [];
  if (latestUserText.trim().length > 0) {
    try {
      retrievedMemories = await searchMemoriesForBot({
        ownerId: userId,
        botId: respondingBot.id,
        query: latestUserText,
      });
    } catch (error) {
      console.error("Failed to retrieve bot memories:", error);
    }
  }

  const memoryLines =
    retrievedMemories.length > 0
      ? retrievedMemories
          .map(
            (item) => `- [id: ${item.id}] (${item.category}) ${item.content}`,
          )
          .join("\n")
      : "- None retrieved for this message.";

  const memoryInstruction = [
    "## Long-term Memory",
    "Relevant memories you have saved for this user:",
    memoryLines,
    "",
    "You have memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`).",
    "- **Be proactive—do NOT wait for the user to ask you to remember.** Whenever the user explains something or shares useful context (how their project/system/workflow works, domain rules or concepts they explain, tech stack, preferences, goals, standing instructions, personal background, or decisions), immediately call `saveMemory` in the background during your turn.",
    "- If the user explains multiple distinct facts or concepts in one message, save each as its own concise, self-contained memory.",
    "- If new information refines, clarifies, or supersedes a memory listed above, proactively call `updateMemory` with its `id` instead of creating a duplicate.",
    "- Call `deleteMemory` if a saved memory is contradicted/outdated or the user asks you to forget it.",
    "- Save silently as part of answering—do not announce 'I saved that to memory' in your reply unless the user explicitly asked you to remember it.",
    "- Skip saving only for pure greetings, acknowledgments, or one-off questions that reveal no reusable context.",
  ].join("\n");

  instructions = `${instructions}\n\n${memoryInstruction}`;

  const webSearchTools = createWebSearchTools();
  if (isWebSearchEnabled()) {
    const webSearchInstruction = [
      "## Web Search",
      "You have default web search tools (`webSearch`, `getWebPageContents`) powered by Exa.",
      "- Use `webSearch` when the user asks about recent events, up-to-date facts, current documentation, or anything that benefits from live web verification.",
      "- Use `getWebPageContents` when the user shares specific URLs or when you need deeper content from a search result page.",
      "- Cite sources inline using markdown links (`[Title](url)`) whenever you rely on web search results.",
    ].join("\n");
    instructions = `${instructions}\n\n${webSearchInstruction}`;
  }

  const browserTools = createBrowserTools({ ownerId: userId });
  if (isBrowserEnabled()) {
    const browserInstruction = [
      "## Headless Browser (Cloudflare + Stagehand)",
      "You have durable headless browser tools (`browserReadPage`, `browserScreenshot`, `runBrowserTask`) backed by Cloudflare Browser Run and Stagehand.",
      "- Prefer `webSearch` / `getWebPageContents` for normal web searches and static articles.",
      "- Use `browserReadPage` when a page requires JavaScript rendering to read cleanly.",
      "- Use `browserScreenshot` when the user asks to see a screenshot of a URL (it renders the image directly in chat—do not paste raw base64 or embed markdown images `![...](url)` pointing to webpage URLs).",
      "- Use `runBrowserTask` for multi-step interactive tasks (clicking buttons, navigating SPAs, filtering tables, filling public forms, or taking screenshots after interacting with a page).",
      "- Cite source URLs inline when reporting findings from the browser.",
    ].join("\n");
    instructions = `${instructions}\n\n${browserInstruction}`;
  }

  const assignedConnections = await db
    .select({
      id: connections.id,
      toolkitSlug: connections.toolkitSlug,
      displayName: connections.displayName,
      composioConnectedAccountId: connections.composioConnectedAccountId,
    })
    .from(botConnections)
    .innerJoin(connections, eq(botConnections.connectionId, connections.id))
    .where(
      and(
        eq(botConnections.botId, respondingBot.id),
        eq(connections.ownerId, userId),
        eq(connections.status, "active"),
      ),
    );

  const memoryTools = createMemoryTools({
    ownerId: userId,
    botId: respondingBot.id,
    channelId: channel.id,
    sourceMessageId: latestUserMessage?.id ?? null,
  });

  let mcpClient: MCPClient | null = null;
  let mcpTools: Awaited<ReturnType<MCPClient["tools"]>> = {};
  let mcpClosed = false;

  const onRequestAbort = () => {
    void closeMcpClient();
  };

  const closeMcpClient = async () => {
    req.signal.removeEventListener("abort", onRequestAbort);
    if (mcpClosed || !mcpClient) return;
    mcpClosed = true;
    await mcpClient.close().catch((error) => {
      console.error("Failed to close MCP client:", error);
    });
  };

  req.signal.addEventListener("abort", onRequestAbort, { once: true });

  if (assignedConnections.length > 0 && !req.signal.aborted) {
    try {
      const mcpSession = await createBotMcpSession({
        ownerId: userId,
        activeConnections: assignedConnections,
      });

      mcpClient = await createMCPClient({
        transport: {
          type: "http",
          url: mcpSession.mcpUrl,
          headers: mcpSession.mcpHeaders,
          redirect: "error",
        },
        initializationOptions: {
          timeout: 10_000,
          signal: req.signal,
        },
      });

      mcpTools = await mcpClient.tools();

      const appList = assignedConnections
        .map((conn) => `- ${conn.displayName} (${conn.toolkitSlug})`)
        .join("\n");

      instructions = [
        instructions,
        "",
        "## Connected Apps (MCP Tools)",
        "You have live tool access to the following workspace connections:",
        appList,
        "Use the available MCP tools when the user asks to read, search, or act on these apps.",
      ].join("\n");
    } catch (error) {
      console.error("Failed to initialize Composio MCP client for bot:", error);
      await closeMcpClient();
      mcpClient = null;
    }
  }

  const COMPLETED_TOOL_STATES = new Set([
    "output-available",
    "output-error",
    "output-denied",
  ]);

  const sanitizedMessagesForModel: ChatUIMessage[] = messagesForModel
    .map((msg) => {
      if (msg.role !== "assistant") return msg;
      return {
        ...msg,
        parts: msg.parts
          .filter(
            (part) =>
              !isToolUIPart(part) || COMPLETED_TOOL_STATES.has(part.state),
          )
          .map((part) => {
            if (
              !("output" in part) ||
              !part.output ||
              typeof part.output !== "object"
            ) {
              return part;
            }
            const out = part.output as Record<string, unknown>;
            if (
              typeof out.imageDataUrl !== "string" &&
              !Array.isArray(out.screenshots) &&
              typeof out.recordingToken !== "string" &&
              typeof out.runToken !== "string"
            ) {
              return part;
            }
            const {
              imageDataUrl: _img,
              recordingToken: _recTok,
              runToken: _runTok,
              screenshots,
              ...rest
            } = out;
            return {
              ...part,
              output: {
                ...rest,
                ...(typeof out.imageDataUrl === "string"
                  ? { displayedInChat: true }
                  : {}),
                ...(Array.isArray(screenshots)
                  ? {
                      screenshotCount: screenshots.length,
                      screenshotsDisplayedInChat: screenshots.length > 0,
                    }
                  : {}),
              },
            };
          }) as ChatUIMessage["parts"],
      };
    })
    .filter((msg) => !(msg.role === "assistant" && msg.parts.length === 0));

  const allTools = {
    ...mcpTools,
    ...memoryTools,
    ...webSearchTools,
    ...browserTools,
  };

  try {
    const modelMessages = await convertToModelMessages(
      sanitizedMessagesForModel,
      { tools: allTools },
    );

    const targetBot = respondingBot;

    const result = streamText({
      model: google(DEFAULT_MODEL),
      instructions,
      messages: modelMessages,
      tools: allTools,
      stopWhen: isStepCount(assignedConnections.length > 0 ? 10 : 8),
      abortSignal: req.signal,
      onEnd: closeMcpClient,
      onAbort: closeMcpClient,
      onError: async ({ error }) => {
        console.error("Chat streamText error:", {
          channelId: channel.id,
          botId: targetBot.id,
          model: DEFAULT_MODEL,
          error,
        });
        await closeMcpClient();
      },
    });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        originalMessages: [] as ChatUIMessage[],
        generateMessageId,
        redactToolErrors: false,
        onError: (error) => {
          console.error("Chat UI message stream error:", {
            channelId: channel.id,
            botId: targetBot.id,
            model: DEFAULT_MODEL,
            error,
          });
          return getSafeChatErrorMessage(error);
        },
        messageMetadata: ({ part }) => {
          if (part.type === "start") {
            return { senderBotId: targetBot.id };
          }
          return undefined;
        },
        onEnd: async ({ responseMessage }) => {
          if (!responseMessage || responseMessage.parts.length === 0) {
            return;
          }

          const persistableParts = responseMessage.parts.filter(
            (part) =>
              !isToolUIPart(part) || COMPLETED_TOOL_STATES.has(part.state),
          );
          if (persistableParts.length === 0) {
            return;
          }

          const replyText = getTextFromParts(persistableParts);
          const botMentionedIds =
            channel.type === "group"
              ? extractMentionedBotIds(replyText, activeBots, {
                  excludeBotId: targetBot.id,
                })
              : [];

          await db.transaction(async (tx) => {
            await tx
              .select({ id: channels.id })
              .from(channels)
              .where(eq(channels.id, channel.id))
              .for("update");

            const [posRow] = await tx
              .select({
                maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
              })
              .from(messages)
              .where(eq(messages.channelId, channel.id));

            const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

            await tx
              .insert(messages)
              .values({
                id: responseMessage.id,
                channelId: channel.id,
                position: nextPosition,
                role: responseMessage.role,
                senderUserId: null,
                senderBotId: targetBot.id,
                parts: persistableParts,
                mentionedBotIds: botMentionedIds,
                metadata: {
                  ...(responseMessage.metadata ?? {}),
                  senderBotId: targetBot.id,
                },
              })
              .onConflictDoUpdate({
                target: messages.id,
                set: {
                  parts: persistableParts,
                  mentionedBotIds: botMentionedIds,
                  metadata: {
                    ...(responseMessage.metadata ?? {}),
                    senderBotId: targetBot.id,
                  },
                },
              });

            await tx
              .update(channels)
              .set({ updatedAt: new Date() })
              .where(eq(channels.id, channel.id));
          });
        },
      }),
    });
  } catch (error) {
    await closeMcpClient();
    throw error;
  }
}
