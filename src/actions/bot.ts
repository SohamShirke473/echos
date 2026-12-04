"use server";

import { auth } from "@clerk/nextjs/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bots, chatMembers, chats, createBotInputSchema } from "@/db/schema";
import { botFormSchema } from "@/lib/bot-input";

export type CreateBotResult =
  | { success: true }
  | { success: false; error: string };

export type UpdateBotSettingsResult =
  | { success: true }
  | { success: false; error: string };

export type DeleteBotResult =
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

export async function updateBotSettings(
  chatId: string,
  input: unknown,
): Promise<UpdateBotSettingsResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to update bot settings." };
  }

  const parsed = botFormSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ??
        "Check the bot settings and try again.",
    };
  }

  const [chat] = await db
    .select({ id: chats.id, botId: bots.id })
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

  if (!chat) {
    return { success: false, error: "This bot could not be found." };
  }

  try {
    await db.batch([
      db
        .update(bots)
        .set({
          name: parsed.data.name,
          job: parsed.data.job,
          avatar: parsed.data.avatar,
          instructions: parsed.data.instructions ?? "",
        })
        .where(and(eq(bots.id, chat.botId), eq(bots.userId, userId))),
      db
        .update(chats)
        .set({ name: parsed.data.name })
        .where(and(eq(chats.id, chat.id), eq(chats.userId, userId))),
    ]);
  } catch (error) {
    console.error("Failed to update bot settings", error);
    return {
      success: false,
      error: "We couldn’t save these settings. Please try again.",
    };
  }

  revalidatePath(`/dashboard/chats/${chat.id}`);
  revalidatePath("/dashboard", "layout");
  return { success: true };
}

export async function deleteBotFromChat(
  chatId: string,
): Promise<DeleteBotResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to delete this bot." };
  }

  const [chat] = await db
    .select({ id: chats.id, botId: bots.id })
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

  if (!chat) {
    return { success: false, error: "This bot could not be found." };
  }

  try {
    await db.batch([
      db
        .delete(chats)
        .where(
          and(
            eq(chats.userId, userId),
            eq(chats.kind, "direct"),
            inArray(
              chats.id,
              db
                .select({ chatId: chatMembers.chatId })
                .from(chatMembers)
                .where(eq(chatMembers.botId, chat.botId)),
            ),
          ),
        ),
      db
        .delete(bots)
        .where(and(eq(bots.id, chat.botId), eq(bots.userId, userId))),
    ]);
  } catch (error) {
    console.error("Failed to delete bot", error);
    return {
      success: false,
      error: "We couldn’t delete this bot. Please try again.",
    };
  }

  revalidatePath("/dashboard", "layout");
  return { success: true };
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
