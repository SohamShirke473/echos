"use server";

import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bots, chatMembers, chats } from "@/db/schema";
import { chatIdSchema } from "@/features/chats/schema";

export type ChatWithMember = {
  id: string;
  name: string;
  member: {
    name: string;
    job: string;
    avatar: number;
    instructions: string;
  };
};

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

  const [row] = await db
    .select({
      id: chats.id,
      chatName: chats.name,
      memberName: bots.name,
      memberJob: bots.job,
      memberAvatar: bots.avatar,
      memberInstructions: bots.instructions,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(
      bots,
      and(eq(bots.id, chatMembers.botId), eq(bots.userId, userId)),
    )
    .where(
      and(
        eq(chats.id, parsedChatId.data),
        eq(chats.userId, userId),
        eq(chats.kind, "direct"),
      ),
    )
    .orderBy(asc(chatMembers.joinedAt))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.chatName ?? row.memberName,
    member: {
      name: row.memberName,
      job: row.memberJob,
      avatar: row.memberAvatar,
      instructions: row.memberInstructions,
    },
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
