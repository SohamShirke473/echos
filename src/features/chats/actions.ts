"use server";

import { auth } from "@clerk/nextjs/server";
import type { UIMessage } from "ai";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bots, chatMembers, chats } from "@/db/schema";
import {
  type ChatWithBot,
  getChatWithBot,
  getMessagesByChatId,
} from "@/features/chats/data";
import { chatIdSchema } from "@/features/chats/schema";

export type ChatWithMember = {
  id: string;
  name: string;
  member: {
    id: string;
    name: string;
    job: string;
    avatar: number;
    instructions: string;
    sandboxToolsEnabled: boolean;
  };
};

export type ChatThread = {
  chat: ChatWithMember;
  messages: UIMessage[];
};

function toChatWithMember(chat: ChatWithBot): ChatWithMember {
  return {
    id: chat.id,
    name: chat.name,
    member: {
      id: chat.bot.id,
      name: chat.bot.name,
      job: chat.bot.job,
      avatar: chat.bot.avatar,
      instructions: chat.bot.instructions,
      sandboxToolsEnabled: chat.bot.sandboxToolsEnabled,
    },
  };
}

export type SidebarChat = {
  id: string;
  name: string;
  lastMessageAt: Date;
  botName: string | null;
  botAvatar: number;
};

export async function getChatById(
  chatId: string,
): Promise<ChatWithMember | null> {
  const parsedChatId = chatIdSchema.safeParse(chatId);
  if (!parsedChatId.success) {
    return null;
  }

  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const chat = await getChatWithBot(parsedChatId.data, userId);

  return chat ? toChatWithMember(chat) : null;
}

export async function getChatThread(
  chatId: string,
): Promise<ChatThread | null> {
  const parsedChatId = chatIdSchema.safeParse(chatId);
  if (!parsedChatId.success) {
    return null;
  }

  const { userId } = await auth();

  if (!userId) {
    return null;
  }

  const chat = await getChatWithBot(parsedChatId.data, userId);

  if (!chat) {
    return null;
  }

  return {
    chat: toChatWithMember(chat),
    messages: await getMessagesByChatId(chat.id),
  };
}

export async function getSidebarChats(): Promise<SidebarChat[]> {
  const { userId } = await auth();

  if (!userId) {
    return [];
  }

  const rows = await db
    .select({
      id: chats.id,
      name: chats.name,
      lastMessageAt: chats.lastMessageAt,
      botName: bots.name,
      botAvatar: bots.avatar,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(
      bots,
      and(eq(bots.id, chatMembers.botId), eq(bots.userId, userId)),
    )
    .where(eq(chats.userId, userId))
    .orderBy(desc(chats.lastMessageAt), asc(chatMembers.joinedAt));

  const chatsById = new Map<string, SidebarChat>();

  for (const row of rows) {
    const existing = chatsById.get(row.id);

    if (!existing) {
      chatsById.set(row.id, {
        id: row.id,
        name: row.name ?? row.botName ?? "Untitled chat",
        lastMessageAt: row.lastMessageAt,
        botName: row.botName,
        botAvatar: row.botAvatar ?? 1,
      });
      continue;
    }

    // A chat can have several members. Use the first bot as its avatar until
    // group chats get dedicated treatment.
    if (!existing.botName && row.botName) {
      existing.botName = row.botName;
      existing.botAvatar = row.botAvatar ?? 1;
    }
  }

  return [...chatsById.values()];
}
