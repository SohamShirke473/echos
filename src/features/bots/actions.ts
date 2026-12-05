"use server";

import { auth } from "@clerk/nextjs/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bots, chatMembers, chats, createBotInputSchema } from "@/db/schema";
import { type BotFormInput, botFormSchema } from "@/features/bots/schema";
import { chatIdSchema } from "@/features/chats/schema";
import { getBotComposioSession } from "@/features/integrations/data";
import { deleteComposioSessionBestEffort } from "@/features/integrations/runtime";

export type BotActionResult =
  | { success: true }
  | { success: false; error: string };

export type CreateBotResult = BotActionResult;
export type UpdateBotSettingsResult = BotActionResult;
export type DeleteBotResult = BotActionResult;

async function getBotChatForUser(chatId: string, userId: string) {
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

  return chat;
}

export async function updateBotSettings(
  chatId: string,
  input: BotFormInput,
): Promise<UpdateBotSettingsResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to update bot settings." };
  }

  const parsedChatId = chatIdSchema.safeParse(chatId);
  if (!parsedChatId.success) {
    return { success: false, error: "This bot could not be found." };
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

  const chat = await getBotChatForUser(parsedChatId.data, userId);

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

export async function updateBotSandboxToolsAccess(
  botId: string,
  enabled: boolean,
): Promise<BotActionResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to update bot access." };
  }

  if (typeof botId !== "string" || botId.length < 1 || botId.length > 200) {
    return { success: false, error: "This bot could not be found." };
  }

  if (typeof enabled !== "boolean") {
    return {
      success: false,
      error: "Choose whether sandbox access is enabled.",
    };
  }

  try {
    const updated = await db
      .update(bots)
      .set({ sandboxToolsEnabled: enabled })
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
      .returning({ id: bots.id });

    if (updated.length === 0) {
      return { success: false, error: "This bot could not be found." };
    }
  } catch (error) {
    console.error("Failed to update bot sandbox access", error);
    return {
      success: false,
      error: "We couldn’t update sandbox access. Please try again.",
    };
  }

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

  const parsedChatId = chatIdSchema.safeParse(chatId);
  if (!parsedChatId.success) {
    return { success: false, error: "This bot could not be found." };
  }

  const chat = await getBotChatForUser(parsedChatId.data, userId);

  if (!chat) {
    return { success: false, error: "This bot could not be found." };
  }

  const composioSession = await getBotComposioSession(chat.botId);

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

  if (composioSession) {
    await deleteComposioSessionBestEffort(composioSession.sessionId);
  }

  revalidatePath("/dashboard", "layout");
  return { success: true };
}

export async function createBot(input: BotFormInput): Promise<CreateBotResult> {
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
