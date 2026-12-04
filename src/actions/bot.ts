"use server";

import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bots, chatMembers, chats, createBotInputSchema } from "@/db/schema";

export type CreateBotResult =
  | { success: true }
  | { success: false; error: string };

export type SidebarChat = {
  id: string;
  name: string;
  lastMessageAt: Date;
  botName: string | null;
  botAvatar: number;
};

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

export async function createBot(input: unknown): Promise<CreateBotResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to create a bot." };
  }

  const parsed = createBotInputSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ??
        "Check the bot details and try again.",
    };
  }

  try {
    const { name, job, avatar, instructions } = parsed.data;
    const botId = nanoid();
    const chatId = nanoid();

    await db.batch([
      db.insert(bots).values({
        id: botId,
        userId,
        name,
        job,
        avatar,
        instructions: instructions ?? "",
      }),
      db.insert(chats).values({
        id: chatId,
        userId,
        kind: "direct",
        name,
      }),
      db.insert(chatMembers).values({ chatId, botId }),
    ]);
  } catch (error) {
    console.error("Failed to create bot", error);
    return {
      success: false,
      error: "We couldn’t create your bot. Please try again.",
    };
  }

  revalidatePath("/dashboard", "layout");
  return { success: true };
}
