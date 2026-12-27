import { google } from "@ai-sdk/google";
import { createMCPClient, type MCPClient } from "@ai-sdk/mcp";
import { auth } from "@clerk/nextjs/server";
import {
  createUIMessageStreamResponse,
  isStepCount,
  isToolUIPart,
  streamText,
  tokenUsage,
  toUIMessageStream,
} from "ai";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { botConnections, connections } from "@/db/schema";
import "@/env";
import { createBrowserTools, isBrowserEnabled } from "@/modules/browser";
import { type ChatUIMessage, extractMentionedBotIds } from "@/modules/chat";
import {
  buildBotInstructions,
  COMPLETED_TOOL_STATES,
  channelIdSchema,
  chatRequestSchema,
  createChatHistoryTools,
  DEFAULT_MODEL,
  generateMessageId,
  getSafeChatErrorMessage,
  getTextFromParts,
  incomingUserMessageSchema,
  loadUncompactedMessages,
  persistAssistantMessage,
  persistUserMessage,
  prepareModelMessages,
  recordSessionUsageAndMaybeCompact,
  remapGroupMessages,
  resolveActiveSession,
} from "@/modules/chat/server";
import { createBotMcpSession } from "@/modules/connections/server";
import {
  createMemoryTools,
  searchMemoriesForBot,
} from "@/modules/memories/server";
import { createWebSearchTools, isWebSearchEnabled } from "@/modules/search";

export const maxDuration = 120;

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

  const sessionResult = await resolveActiveSession({
    channelId: channel.id,
    requestedSessionId: parsed.data.sessionId,
  });
  if (sessionResult.error) {
    return Response.json(
      { error: sessionResult.error.message },
      { status: sessionResult.error.status },
    );
  }
  const resolvedSession = sessionResult.session;

  const latestIncoming =
    parsed.data.message ??
    parsed.data.messages
      ?.filter((msg) => !(msg.role === "assistant" && msg.parts.length === 0))
      .at(-1);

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

    await persistUserMessage({
      channelId: channel.id,
      session: resolvedSession,
      userId,
      requestedId: parsedUser.data.id,
      parts: parsedUser.data.parts,
      userText,
      mentionedBotIds,
    });
  }

  const authoritativeMessages = await loadUncompactedMessages({
    channelId: channel.id,
    sessionId: resolvedSession.id,
    compactedUpToPosition: resolvedSession.compactedUpToPosition,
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

  const messagesForModel =
    channel.type === "group"
      ? remapGroupMessages({
          messages: authoritativeMessages,
          respondingBotId: respondingBot.id,
          botNameById,
        })
      : authoritativeMessages;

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

  let mcpClient: MCPClient | null = null;
  let mcpTools: Awaited<ReturnType<MCPClient["tools"]>> = {};
  let mcpClosed = false;
  let connectedApps: Array<{ displayName: string; toolkitSlug: string }> = [];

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
      connectedApps = assignedConnections;
    } catch (error) {
      console.error("Failed to initialize Composio MCP client for bot:", error);
      await closeMcpClient();
      mcpClient = null;
    }
  }

  const instructions = buildBotInstructions({
    channelType: channel.type,
    channelName: channel.name,
    respondingBot,
    activeBots,
    isFinalTurn: parsed.data.isFinalTurn,
    retrievedMemories,
    webSearchEnabled: isWebSearchEnabled(),
    browserEnabled: isBrowserEnabled(),
    connectedApps,
  });

  const allTools = {
    ...mcpTools,
    ...createMemoryTools({
      ownerId: userId,
      botId: respondingBot.id,
      channelId: channel.id,
      sourceMessageId: latestUserMessage?.id ?? null,
    }),
    ...createChatHistoryTools({
      ownerId: userId,
      channelId: channel.id,
      sessionId: resolvedSession.id,
    }),
    ...createWebSearchTools(),
    ...createBrowserTools({ ownerId: userId }),
  };

  try {
    const modelMessages = await prepareModelMessages({
      messages: messagesForModel,
      tools: allTools,
      compactedSummary: resolvedSession.compactedSummary,
    });

    const usage = tokenUsage();
    const targetBot = respondingBot;

    const result = streamText({
      model: google(DEFAULT_MODEL),
      instructions,
      messages: modelMessages,
      tools: allTools,
      stopWhen: isStepCount(assignedConnections.length > 0 ? 10 : 8),
      abortSignal: req.signal,
      onStepEnd: usage.onStepEnd,
      onEnd: async () => {
        const lastInputTokens = usage.last?.inputTokens ?? 0;
        console.info("Chat turn token usage:", {
          channelId: channel.id,
          sessionId: resolvedSession.id,
          botId: targetBot.id,
          lastInputTokens,
          totals: usage.totals,
        });

        await recordSessionUsageAndMaybeCompact({
          sessionId: resolvedSession.id,
          lastInputTokens,
          tokenUsageSnapshot: usage.toJSON(),
          uncompactedMessageCount: authoritativeMessages.length,
        });

        await closeMcpClient();
      },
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
        messageMetadata: ({ part }) =>
          part.type === "start" ? { senderBotId: targetBot.id } : undefined,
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

          await persistAssistantMessage({
            channelId: channel.id,
            sessionId: resolvedSession.id,
            messageId: responseMessage.id,
            role: responseMessage.role,
            senderBotId: targetBot.id,
            parts: persistableParts,
            mentionedBotIds: botMentionedIds,
            metadata: responseMessage.metadata,
          });
        },
      }),
    });
  } catch (error) {
    await closeMcpClient();
    throw error;
  }
}
