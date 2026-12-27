"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { bots, channelBots, channels, chatSessions } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { requireUserId } from "@/lib/auth";
import {
  type CreateGroupInput,
  createGroupSchema,
  type UpdateGroupInput,
  updateGroupSchema,
} from "./schema";

const channelIdSchema = z.uuid("Invalid channel ID");

export async function createGroupChannel(
  input: CreateGroupInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsed = createGroupSchema.safeParse(input);

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid group details",
      };
    }

    const uniqueBotIds = Array.from(new Set(parsed.data.botIds));
    if (uniqueBotIds.length < 2) {
      return {
        success: false,
        error: "Select at least 2 bots for a group",
      };
    }

    const ownedBots = await db
      .select({ id: bots.id })
      .from(bots)
      .where(
        and(
          eq(bots.ownerId, userId),
          eq(bots.isArchived, false),
          inArray(bots.id, uniqueBotIds),
        ),
      );

    if (ownedBots.length !== uniqueBotIds.length) {
      return {
        success: false,
        error: "One or more selected bots are unavailable",
      };
    }

    const resolvedDefaultBotId =
      parsed.data.defaultBotId &&
      uniqueBotIds.includes(parsed.data.defaultBotId)
        ? parsed.data.defaultBotId
        : (uniqueBotIds[0] ?? null);

    const created = await db.transaction(async (tx) => {
      const [groupChannel] = await tx
        .insert(channels)
        .values({
          ownerId: userId,
          type: "group",
          name: parsed.data.name,
          defaultBotId: resolvedDefaultBotId,
        })
        .returning({ id: channels.id });

      if (!groupChannel) {
        return null;
      }

      await tx.insert(channelBots).values(
        uniqueBotIds.map((botId) => ({
          channelId: groupChannel.id,
          botId,
        })),
      );

      return groupChannel;
    });

    if (!created) {
      return { success: false, error: "Failed to create group" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: created };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create group",
    };
  }
}

export async function updateGroupChannel(
  channelId: string,
  input: UpdateGroupInput,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = channelIdSchema.safeParse(channelId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid channel ID" };
    }

    const parsed = updateGroupSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid group details",
      };
    }

    const uniqueBotIds = Array.from(new Set(parsed.data.botIds));
    const ownedBots = await db
      .select({ id: bots.id })
      .from(bots)
      .where(
        and(
          eq(bots.ownerId, userId),
          eq(bots.isArchived, false),
          inArray(bots.id, uniqueBotIds),
        ),
      );

    if (ownedBots.length !== uniqueBotIds.length) {
      return {
        success: false,
        error: "One or more selected bots are unavailable",
      };
    }

    const resolvedDefaultBotId =
      parsed.data.defaultBotId &&
      uniqueBotIds.includes(parsed.data.defaultBotId)
        ? parsed.data.defaultBotId
        : (uniqueBotIds[0] ?? null);

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: channels.id })
        .from(channels)
        .where(
          and(
            eq(channels.id, parsedId.data),
            eq(channels.ownerId, userId),
            eq(channels.type, "group"),
          ),
        )
        .limit(1);

      if (!existing) {
        return null;
      }

      await tx
        .update(channels)
        .set({
          name: parsed.data.name,
          defaultBotId: resolvedDefaultBotId,
        })
        .where(eq(channels.id, existing.id));

      await tx
        .delete(channelBots)
        .where(eq(channelBots.channelId, existing.id));

      await tx.insert(channelBots).values(
        uniqueBotIds.map((botId) => ({
          channelId: existing.id,
          botId,
        })),
      );

      return existing;
    });

    if (!updated) {
      return { success: false, error: "Group not found" };
    }

    revalidatePath("/dashboard", "layout");
    revalidatePath(`/dashboard/chat/${parsedId.data}`);
    return { success: true, data: updated };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update group",
    };
  }
}

export async function deleteGroupChannel(
  channelId: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = channelIdSchema.safeParse(channelId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid channel ID" };
    }

    const [deleted] = await db
      .delete(channels)
      .where(
        and(
          eq(channels.id, parsedId.data),
          eq(channels.ownerId, userId),
          eq(channels.type, "group"),
        ),
      )
      .returning({ id: channels.id });

    if (!deleted) {
      return { success: false, error: "Group not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: deleted };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete group",
    };
  }
}

export async function createChatSession(
  channelId: string,
  title?: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = channelIdSchema.safeParse(channelId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid channel ID" };
    }

    const [owned] = await db
      .select({ id: channels.id })
      .from(channels)
      .where(and(eq(channels.id, parsedId.data), eq(channels.ownerId, userId)))
      .limit(1);

    if (!owned) {
      return { success: false, error: "Channel not found" };
    }

    const [created] = await db
      .insert(chatSessions)
      .values({
        channelId: owned.id,
        title: title?.trim() || null,
      })
      .returning({ id: chatSessions.id });

    if (!created) {
      return { success: false, error: "Failed to create session" };
    }

    revalidatePath(`/dashboard/chat/${owned.id}`);
    return { success: true, data: created };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to create session",
    };
  }
}
