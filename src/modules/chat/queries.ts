import "server-only";

import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bots, channels, chatSessions, messages } from "@/db/schema";
import type {
  ChatBotSummary,
  ChatChannelData,
  ChatMessageMetadata,
  ChatSessionSummary,
  ChatUIMessage,
  DmChannelItem,
  GroupChannelItem,
  SidebarData,
} from "./types";

const INITIAL_MESSAGE_PAGE_SIZE = 50;

const channelIdSchema = z.uuid();

export type {
  ChatBotSummary,
  ChatChannelData,
  ChatMessageMetadata,
  ChatSessionSummary,
  ChatUIMessage,
  DmChannelItem,
  GroupChannelItem,
  SidebarData,
};

export async function getDmChannels(): Promise<DmChannelItem[]> {
  const { userId } = await auth();
  if (!userId) {
    return [];
  }

  const rows = await db
    .select({
      id: channels.id,
      updatedAt: channels.updatedAt,
      botId: bots.id,
      botName: bots.name,
      botJob: bots.job,
      botAvatarSeed: bots.avatarSeed,
    })
    .from(channels)
    .innerJoin(bots, eq(channels.defaultBotId, bots.id))
    .where(
      and(
        eq(channels.ownerId, userId),
        eq(channels.type, "dm"),
        eq(bots.isArchived, false),
      ),
    )
    .orderBy(desc(channels.updatedAt));

  return rows.map((row) => ({
    id: row.id,
    updatedAt: row.updatedAt,
    bot: {
      id: row.botId,
      name: row.botName,
      job: row.botJob,
      avatarSeed: row.botAvatarSeed,
    },
  }));
}

export async function getSidebarData(): Promise<SidebarData> {
  const { userId } = await auth();
  if (!userId) {
    return { dms: [], groups: [], availableBots: [] };
  }

  const [dms, groupRows, activeBots] = await Promise.all([
    getDmChannels(),
    db.query.channels.findMany({
      where: {
        ownerId: userId,
        type: "group",
      },
      orderBy: {
        updatedAt: "desc",
      },
      with: {
        bots: true,
      },
    }),
    db
      .select({
        id: bots.id,
        name: bots.name,
        job: bots.job,
        avatarSeed: bots.avatarSeed,
      })
      .from(bots)
      .where(and(eq(bots.ownerId, userId), eq(bots.isArchived, false)))
      .orderBy(desc(bots.createdAt)),
  ]);

  const groups: GroupChannelItem[] = groupRows.map((group) => ({
    id: group.id,
    name: group.name ?? "Untitled Group",
    updatedAt: group.updatedAt,
    bots: group.bots
      .filter((bot) => !bot.isArchived)
      .map((bot) => ({
        id: bot.id,
        name: bot.name,
        job: bot.job,
        avatarSeed: bot.avatarSeed,
      })),
  }));

  return {
    dms,
    groups,
    availableBots: activeBots,
  };
}

export async function getChatByChannelId(
  channelId: string,
  options?: { sessionId?: string },
): Promise<ChatChannelData | null> {
  const { userId } = await auth();
  if (!userId) {
    return null;
  }

  const parsedId = channelIdSchema.safeParse(channelId);
  if (!parsedId.success) {
    return null;
  }

  const parsedSessionId = options?.sessionId
    ? channelIdSchema.safeParse(options.sessionId)
    : null;

  const [channel, availableBots, sessionRows, oldestSessionRows] =
    await Promise.all([
      db.query.channels.findFirst({
        where: {
          id: parsedId.data,
          ownerId: userId,
        },
        with: {
          defaultBot: true,
          bots: true,
        },
      }),
      db
        .select({
          id: bots.id,
          name: bots.name,
          job: bots.job,
          avatarSeed: bots.avatarSeed,
        })
        .from(bots)
        .where(and(eq(bots.ownerId, userId), eq(bots.isArchived, false)))
        .orderBy(desc(bots.createdAt)),
      db
        .select({
          id: chatSessions.id,
          title: chatSessions.title,
          compactedSummary: chatSessions.compactedSummary,
          lastInputTokens: chatSessions.lastInputTokens,
          updatedAt: chatSessions.updatedAt,
        })
        .from(chatSessions)
        .where(eq(chatSessions.channelId, parsedId.data))
        .orderBy(desc(chatSessions.updatedAt))
        .limit(30),
      db
        .select({ id: chatSessions.id })
        .from(chatSessions)
        .where(eq(chatSessions.channelId, parsedId.data))
        .orderBy(asc(chatSessions.createdAt))
        .limit(1),
    ]);

  if (!channel) {
    return null;
  }

  if (channel.type === "dm") {
    if (!channel.defaultBot || channel.defaultBot.isArchived) {
      return null;
    }
  }

  const requestedSession = parsedSessionId?.success
    ? sessionRows.find((s) => s.id === parsedSessionId.data)
    : undefined;
  const activeSession = requestedSession ?? sessionRows[0] ?? null;
  const includeLegacyMessages =
    Boolean(activeSession) && oldestSessionRows[0]?.id === activeSession?.id;

  const messageWhere = activeSession
    ? and(
        eq(messages.channelId, channel.id),
        includeLegacyMessages
          ? or(
              eq(messages.sessionId, activeSession.id),
              isNull(messages.sessionId),
            )
          : eq(messages.sessionId, activeSession.id),
      )
    : eq(messages.channelId, channel.id);

  // Single query returning session-scoped messages with their historical senderBot info
  const messageRows = await db
    .select({
      id: messages.id,
      role: messages.role,
      parts: messages.parts,
      senderBotId: messages.senderBotId,
      metadata: messages.metadata,
      position: messages.position,
      senderBot: {
        id: bots.id,
        name: bots.name,
        job: bots.job,
        description: bots.description,
        systemPrompt: bots.systemPrompt,
        avatarSeed: bots.avatarSeed,
      },
    })
    .from(messages)
    .leftJoin(bots, eq(messages.senderBotId, bots.id))
    .where(messageWhere)
    .orderBy(desc(messages.position))
    .limit(INITIAL_MESSAGE_PAGE_SIZE + 1);

  const hasOlderMessages = messageRows.length > INITIAL_MESSAGE_PAGE_SIZE;
  const pageRows = messageRows.slice(0, INITIAL_MESSAGE_PAGE_SIZE).reverse();

  const toSummary = (b: {
    id: string;
    name: string;
    job: string;
    description: string | null;
    systemPrompt: string;
    avatarSeed: string;
  }): ChatBotSummary => ({
    id: b.id,
    name: b.name,
    job: b.job,
    description: b.description,
    systemPrompt: b.systemPrompt,
    avatarSeed: b.avatarSeed,
  });

  const activeGroupBots = channel.bots
    .filter((b) => !b.isArchived)
    .map(toSummary);

  const defaultBotSummary =
    channel.defaultBot && !channel.defaultBot.isArchived
      ? toSummary(channel.defaultBot)
      : (activeGroupBots[0] ?? null);

  const botLookup: Record<string, ChatBotSummary> = {};
  for (const b of activeGroupBots) {
    botLookup[b.id] = b;
  }
  if (defaultBotSummary) {
    botLookup[defaultBotSummary.id] = defaultBotSummary;
  }
  for (const msg of messageRows) {
    if (msg.senderBot?.id && !botLookup[msg.senderBot.id]) {
      botLookup[msg.senderBot.id] = toSummary(msg.senderBot);
    }
  }

  const initialMessages: ChatUIMessage[] = pageRows.map((row) => {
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

  const sessions: ChatSessionSummary[] = sessionRows.map((row) => ({
    id: row.id,
    title: row.title,
    hasSummary: Boolean(row.compactedSummary),
    lastInputTokens: row.lastInputTokens,
    updatedAt: row.updatedAt,
  }));

  return {
    id: channel.id,
    type: channel.type,
    name: channel.name,
    defaultBotId: defaultBotSummary?.id ?? null,
    activeSessionId: activeSession?.id ?? null,
    sessions,
    hasOlderMessages,
    hasCompactedSummary: Boolean(activeSession?.compactedSummary),
    bot: defaultBotSummary,
    bots:
      channel.type === "dm" && defaultBotSummary
        ? [defaultBotSummary]
        : activeGroupBots,
    botLookup,
    availableBots,
    messages: initialMessages,
  };
}
