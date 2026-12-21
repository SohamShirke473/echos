"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { requireUserId } from "@/lib/auth";
import {
  botIdSchema,
  type CreateMemoryInput,
  createMemorySchema,
  memoryIdSchema,
  type UpdateMemoryInput,
  updateMemorySchema,
} from "./schema";
import {
  createMemoryForBot,
  deleteMemoryForBot,
  listMemoriesForBot,
  updateMemoryForBot,
} from "./service";
import type { MemoryItem } from "./types";

function toActionError(error: unknown, fallback: string): string {
  console.error(fallback, error);
  if (error instanceof Error && error.message === "Unauthorized") {
    return "Unauthorized";
  }
  return fallback;
}

export async function getBotMemories(
  botId: string,
): Promise<ActionResult<MemoryItem[]>> {
  try {
    const userId = await requireUserId();
    const parsedBotId = botIdSchema.safeParse(botId);
    if (!parsedBotId.success) {
      return { success: false, error: "Invalid bot ID" };
    }

    const items = await listMemoriesForBot({
      ownerId: userId,
      botId: parsedBotId.data,
    });

    return { success: true, data: items };
  } catch (error) {
    return {
      success: false,
      error: toActionError(error, "Failed to load memories"),
    };
  }
}

export async function createMemory(
  input: CreateMemoryInput,
): Promise<ActionResult<MemoryItem>> {
  try {
    const userId = await requireUserId();
    const parsed = createMemorySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid memory details",
      };
    }

    const created = await createMemoryForBot({
      ownerId: userId,
      botId: parsed.data.botId,
      content: parsed.data.content,
      category: parsed.data.category,
    });

    if (!created) {
      return { success: false, error: "Bot not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: created };
  } catch (error) {
    return {
      success: false,
      error: toActionError(error, "Failed to create memory"),
    };
  }
}

export async function updateMemory(
  memoryId: string,
  input: UpdateMemoryInput,
): Promise<ActionResult<MemoryItem>> {
  try {
    const userId = await requireUserId();
    const parsedId = memoryIdSchema.safeParse(memoryId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid memory ID" };
    }

    const parsed = updateMemorySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid memory update",
      };
    }

    const updated = await updateMemoryForBot({
      ownerId: userId,
      memoryId: parsedId.data,
      content: parsed.data.content,
      category: parsed.data.category,
    });

    if (!updated) {
      return { success: false, error: "Memory not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: updated };
  } catch (error) {
    return {
      success: false,
      error: toActionError(error, "Failed to update memory"),
    };
  }
}

export async function deleteMemory(
  memoryId: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = memoryIdSchema.safeParse(memoryId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid memory ID" };
    }

    const deleted = await deleteMemoryForBot({
      ownerId: userId,
      memoryId: parsedId.data,
    });

    if (!deleted) {
      return { success: false, error: "Memory not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: deleted };
  } catch (error) {
    return {
      success: false,
      error: toActionError(error, "Failed to delete memory"),
    };
  }
}
