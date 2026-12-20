import "server-only";

import { and, desc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { type Bot, bots, channels } from "@/db/schema";
import { requireUserId } from "@/lib/auth";
import type { BotWithDmChannel } from "./types";

export type { BotWithDmChannel };

const botIdSchema = z.uuid("Invalid bot ID");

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
