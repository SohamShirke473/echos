"use server";

import { auth } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { type Bot, bots, channelBots, channels } from "@/db/schema";
import {
  type CreateBotInput,
  createBotSchema,
  type UpdateBotInput,
  updateBotSchema,
} from "./schema";

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export type BotWithDmChannel = Bot & {
  dmChannelId: string | null;
};

const botIdSchema = z.uuid("Invalid bot ID");

async function requireUserId(): Promise<string> {
  const { userId } = await auth();
  if (!userId) {
    throw new Error("Unauthorized");
  }
  return userId;
}

export async function getBots(options?: {
  includeArchived?: boolean;
}): Promise<BotWithDmChannel[]> {
  const userId = await requireUserId();
  const includeArchived = options?.includeArchived ?? false;

  const whereClause = includeArchived
    ? eq(bots.ownerId, userId)
    : and(eq(bots.ownerId, userId), eq(bots.isArchived, false));

  const rows = await db
    .select({
      bot: bots,
      dmChannelId: channels.id,
    })
    .from(bots)
    .leftJoin(
      channels,
      and(
        eq(channels.defaultBotId, bots.id),
        eq(channels.ownerId, userId),
        eq(channels.type, "dm"),
      ),
    )
    .where(whereClause)
    .orderBy(desc(bots.createdAt));

  return rows.map((row) => ({
    ...row.bot,
    dmChannelId: row.dmChannelId ?? null,
  }));
}

export async function getBotById(id: string): Promise<Bot | null> {
  const userId = await requireUserId();
  const parsedId = botIdSchema.safeParse(id);
  if (!parsedId.success) {
    return null;
  }

  const [bot] = await db
    .select()
    .from(bots)
    .where(and(eq(bots.id, parsedId.data), eq(bots.ownerId, userId)))
    .limit(1);

  return bot ?? null;
}

export async function createBot(
  input: CreateBotInput,
): Promise<ActionResult<BotWithDmChannel>> {
  try {
    const userId = await requireUserId();
    const parsed = createBotSchema.safeParse(input);

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid bot details",
      };
    }

    const { name, job, description, systemPrompt, avatarSeed } = parsed.data;

    const created = await db.transaction(async (tx) => {
      const [bot] = await tx
        .insert(bots)
        .values({
          ownerId: userId,
          name,
          job,
          description: description.length > 0 ? description : null,
          systemPrompt,
          avatarSeed,
        })
        .returning();

      if (!bot) {
        return null;
      }

      const [dmChannel] = await tx
        .insert(channels)
        .values({
          ownerId: userId,
          type: "dm",
          name: null,
          defaultBotId: bot.id,
        })
        .returning({ id: channels.id });

      if (!dmChannel) {
        throw new Error("Failed to create DM channel");
      }

      await tx.insert(channelBots).values({
        channelId: dmChannel.id,
        botId: bot.id,
      });

      return {
        ...bot,
        dmChannelId: dmChannel.id,
      };
    });

    if (!created) {
      return { success: false, error: "Failed to create bot" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: created };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create bot",
    };
  }
}

export async function updateBot(
  id: string,
  input: UpdateBotInput,
): Promise<ActionResult<Bot>> {
  try {
    const userId = await requireUserId();
    const parsedId = botIdSchema.safeParse(id);
    if (!parsedId.success) {
      return { success: false, error: "Invalid bot ID" };
    }

    const parsed = updateBotSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid bot details",
      };
    }

    const updates: Partial<typeof bots.$inferInsert> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.job !== undefined) updates.job = parsed.data.job;
    if (parsed.data.description !== undefined) {
      updates.description =
        parsed.data.description.length > 0 ? parsed.data.description : null;
    }
    if (parsed.data.systemPrompt !== undefined) {
      updates.systemPrompt = parsed.data.systemPrompt;
    }
    if (parsed.data.avatarSeed !== undefined) {
      updates.avatarSeed = parsed.data.avatarSeed;
    }

    if (Object.keys(updates).length === 0) {
      return { success: false, error: "No changes provided" };
    }

    const [updated] = await db
      .update(bots)
      .set(updates)
      .where(and(eq(bots.id, parsedId.data), eq(bots.ownerId, userId)))
      .returning();

    if (!updated) {
      return { success: false, error: "Bot not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: updated };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update bot",
    };
  }
}

export async function setBotArchived(
  id: string,
  isArchived: boolean,
): Promise<ActionResult<Bot>> {
  try {
    const userId = await requireUserId();
    const parsedId = botIdSchema.safeParse(id);
    if (!parsedId.success) {
      return { success: false, error: "Invalid bot ID" };
    }

    const [updated] = await db
      .update(bots)
      .set({ isArchived })
      .where(and(eq(bots.id, parsedId.data), eq(bots.ownerId, userId)))
      .returning();

    if (!updated) {
      return { success: false, error: "Bot not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: updated };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to archive bot",
    };
  }
}

export async function deleteBot(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = botIdSchema.safeParse(id);
    if (!parsedId.success) {
      return { success: false, error: "Invalid bot ID" };
    }

    const deleted = await db.transaction(async (tx) => {
      await tx
        .delete(channels)
        .where(
          and(
            eq(channels.ownerId, userId),
            eq(channels.type, "dm"),
            eq(channels.defaultBotId, parsedId.data),
          ),
        );

      const [removedBot] = await tx
        .delete(bots)
        .where(and(eq(bots.id, parsedId.data), eq(bots.ownerId, userId)))
        .returning({ id: bots.id });

      return removedBot ?? null;
    });

    if (!deleted) {
      return { success: false, error: "Bot not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: deleted };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete bot",
    };
  }
}
