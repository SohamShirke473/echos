"use server";

import { auth } from "@clerk/nextjs/server";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { bots, chatMembers, chats, createBotInputSchema } from "@/db/schema";

export type CreateBotResult =
  | { success: true }
  | { success: false; error: string };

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

  revalidatePath("/dashboard");
  return { success: true };
}
