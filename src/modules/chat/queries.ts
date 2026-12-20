import "server-only";

import { auth } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bots, channels } from "@/db/schema";
import type {
  ChatBotSummary,
  ChatChannelData,
  ChatMessageMetadata,
  ChatUIMessage,
  DmChannelItem,
  GroupChannelItem,
  SidebarData,
} from "./types";

const channelIdSchema = z.uuid();

export type {
  ChatBotSummary,
  ChatChannelData,
  ChatMessageMetadata,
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
): Promise<ChatChannelData | null> {
  const { userId } = await auth();
  if (!userId) {
    return null;
  }

  const parsedId = channelIdSchema.safeParse(channelId);
  if (!parsedId.success) {
    return null;
  }

  const [channel, availableBots] = await Promise.all([
    db.query.channels.findFirst({
      where: {
        id: parsedId.data,
        ownerId: userId,
      },
      with: {
        defaultBot: true,
        bots: true,
        messages: {
          orderBy: {
            position: "asc",
          },
          with: {
            senderBot: true,
          },
        },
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

  if (!channel) {
    return null;
  }

  if (channel.type === "dm") {
    if (!channel.defaultBot || channel.defaultBot.isArchived) {
      return null;
    }
  }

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
  for (const msg of channel.messages) {
    if (msg.senderBot && !botLookup[msg.senderBot.id]) {
      botLookup[msg.senderBot.id] = toSummary(msg.senderBot);
    }
  }

  const initialMessages: ChatUIMessage[] = channel.messages.map((row) => {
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

  return {
    id: channel.id,
    type: channel.type,
    name: channel.name,
    defaultBotId: defaultBotSummary?.id ?? null,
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
