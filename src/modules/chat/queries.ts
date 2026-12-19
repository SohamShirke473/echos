import { auth } from "@clerk/nextjs/server";
import type { UIMessage } from "ai";
import { and, desc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bots, channels } from "@/db/schema";

const channelIdSchema = z.uuid();

export interface DmChannelItem {
  id: string;
  updatedAt: Date;
  bot: {
    id: string;
    name: string;
    job: string;
    avatarSeed: string;
  };
}

export interface ChatChannelData {
  id: string;
  type: "dm" | "group";
  name: string | null;
  bot: {
    id: string;
    name: string;
    job: string;
    description: string | null;
    avatarSeed: string;
  };
  messages: UIMessage[];
}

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

  const channel = await db.query.channels.findFirst({
    where: {
      id: parsedId.data,
      ownerId: userId,
    },
    with: {
      defaultBot: true,
      messages: {
        orderBy: {
          position: "asc",
        },
      },
    },
  });

  if (!channel || !channel.defaultBot || channel.defaultBot.isArchived) {
    return null;
  }

  const initialMessages: UIMessage[] = channel.messages.map((row) => ({
    id: row.id,
    role: row.role,
    parts: row.parts,
    ...(row.metadata !== null && row.metadata !== undefined
      ? { metadata: row.metadata }
      : {}),
  }));

  return {
    id: channel.id,
    type: channel.type,
    name: channel.name,
    bot: {
      id: channel.defaultBot.id,
      name: channel.defaultBot.name,
      job: channel.defaultBot.job,
      description: channel.defaultBot.description,
      avatarSeed: channel.defaultBot.avatarSeed,
    },
    messages: initialMessages,
  };
}
