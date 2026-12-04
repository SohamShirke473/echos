import "server-only";

import type { UIMessage } from "ai";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bots, chatMembers, chats, messages } from "@/db/schema";
import type { MemoryRecord } from "@/features/memories/schema";

export type ChatWithBot = {
  id: string;
  name: string;
  bot: {
    id: string;
    name: string;
    job: string;
    avatar: number;
    instructions: string;
    memory: MemoryRecord[];
  };
};

export async function getChatWithBot(
  chatId: string,
  userId: string,
): Promise<ChatWithBot | null> {
  const [row] = await db
    .select({
      id: chats.id,
      chatName: chats.name,
      botId: bots.id,
      botName: bots.name,
      botJob: bots.job,
      botAvatar: bots.avatar,
      botInstructions: bots.instructions,
      botMemory: bots.memory,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(
      bots,
      and(eq(bots.id, chatMembers.botId), eq(bots.userId, userId)),
    )
    .where(
      and(
        eq(chats.id, chatId),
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
    name: row.chatName ?? row.botName,
    bot: {
      id: row.botId,
      name: row.botName,
      job: row.botJob,
      avatar: row.botAvatar,
      instructions: row.botInstructions,
      memory: row.botMemory,
    },
  };
}

export async function getMessagesByChatId(
  chatId: string,
): Promise<UIMessage[]> {
  const rows = await db
    .select({
      id: messages.id,
      role: messages.role,
      parts: messages.parts,
    })
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(asc(messages.createdAt), asc(messages.id));

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    parts: row.parts as unknown as UIMessage["parts"],
  }));
}

export async function insertChatMessage({
  chatId,
  botId,
  userId,
  message,
}: {
  chatId: string;
  botId: string;
  userId: string;
  message: UIMessage;
}): Promise<void> {
  if (
    (message.role !== "user" && message.role !== "assistant") ||
    message.parts.length === 0
  ) {
    return;
  }

  await db
    .insert(messages)
    .values({
      id: message.id,
      chatId,
      botId,
      userId,
      role: message.role,
      parts: message.parts as unknown as Array<Record<string, unknown>>,
    })
    .onConflictDoNothing();
}

export async function touchChat({
  chatId,
  userId,
  preview,
}: {
  chatId: string;
  userId: string;
  preview: string;
}): Promise<void> {
  await db
    .update(chats)
    .set({
      lastMessageAt: new Date(),
      lastMessagePreview: preview.slice(0, 160),
    })
    .where(and(eq(chats.id, chatId), eq(chats.userId, userId)));
}
