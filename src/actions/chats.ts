"use server";

import { auth } from "@clerk/nextjs/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bots, chatMembers, chats } from "@/db/schema";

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

export async function getChatById(
  chatId: string,
): Promise<ChatWithMember | null> {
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
    name: row.chatName ?? row.memberName,
    member: {
      name: row.memberName,
      job: row.memberJob,
      avatar: row.memberAvatar,
      instructions: row.memberInstructions,
    },
  };
}
