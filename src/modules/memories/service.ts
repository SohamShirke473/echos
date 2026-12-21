import "server-only";

import { google } from "@ai-sdk/google";
import { embed } from "ai";
import {
  and,
  asc,
  cosineDistance,
  desc,
  eq,
  isNotNull,
  lte,
  sql,
} from "drizzle-orm";
import { start } from "workflow/api";
import { db } from "@/db";
import { bots, channels, memories, messages } from "@/db/schema";
import {
  embedMemoryWorkflow,
  MEMORY_EMBEDDING_DIMENSIONS,
  MEMORY_EMBEDDING_MODEL,
} from "@/workflows/embed-memory";
import type { MemoryCategory } from "./constants";
import type { MemoryItem, SearchedMemoryItem } from "./types";

export type { MemoryItem, SearchedMemoryItem };

const memoryItemSelect = {
  id: memories.id,
  botId: memories.botId,
  sourceChannelId: memories.sourceChannelId,
  sourceMessageId: memories.sourceMessageId,
  content: memories.content,
  category: memories.category,
  isEmbedded: sql<boolean>`${memories.embedding} is not null`,
  createdAt: memories.createdAt,
  updatedAt: memories.updatedAt,
};

async function triggerEmbedMemory(memoryId: string): Promise<void> {
  try {
    await start(embedMemoryWorkflow, [memoryId]);
  } catch (error) {
    console.error(
      `Failed to start embed-memory workflow for ${memoryId}:`,
      error,
    );
  }
}

export async function listMemoriesForBot(params: {
  ownerId: string;
  botId: string;
}): Promise<MemoryItem[]> {
  return db
    .select(memoryItemSelect)
    .from(memories)
    .where(
      and(
        eq(memories.ownerId, params.ownerId),
        eq(memories.botId, params.botId),
      ),
    )
    .orderBy(desc(memories.updatedAt));
}

export async function createMemoryForBot(params: {
  ownerId: string;
  botId: string;
  content: string;
  category: MemoryCategory;
  sourceChannelId?: string | null;
  sourceMessageId?: string | null;
}): Promise<MemoryItem | null> {
  const sourceChannelId = params.sourceChannelId ?? null;
  const sourceMessageId = params.sourceMessageId ?? null;

  const created = await db.transaction(async (tx) => {
    const [bot] = await tx
      .select({ id: bots.id })
      .from(bots)
      .where(and(eq(bots.id, params.botId), eq(bots.ownerId, params.ownerId)))
      .limit(1);

    if (!bot) {
      return null;
    }

    if (sourceChannelId !== null) {
      const [channel] = await tx
        .select({ id: channels.id })
        .from(channels)
        .where(
          and(
            eq(channels.id, sourceChannelId),
            eq(channels.ownerId, params.ownerId),
          ),
        )
        .limit(1);

      if (!channel) {
        return null;
      }
    }

    if (sourceMessageId !== null) {
      const messageWhere =
        sourceChannelId !== null
          ? and(
              eq(messages.id, sourceMessageId),
              eq(channels.ownerId, params.ownerId),
              eq(messages.channelId, sourceChannelId),
            )
          : and(
              eq(messages.id, sourceMessageId),
              eq(channels.ownerId, params.ownerId),
            );

      const [message] = await tx
        .select({ id: messages.id })
        .from(messages)
        .innerJoin(channels, eq(messages.channelId, channels.id))
        .where(messageWhere)
        .limit(1);

      if (!message) {
        return null;
      }
    }

    const [inserted] = await tx
      .insert(memories)
      .values({
        ownerId: params.ownerId,
        botId: params.botId,
        content: params.content,
        category: params.category,
        sourceChannelId,
        sourceMessageId,
        embedding: null,
      })
      .returning(memoryItemSelect);

    return inserted ?? null;
  });

  if (!created) {
    return null;
  }

  await triggerEmbedMemory(created.id);
  return created;
}

export async function updateMemoryForBot(params: {
  ownerId: string;
  memoryId: string;
  botId?: string;
  content?: string;
  category?: MemoryCategory;
}): Promise<MemoryItem | null> {
  const whereClause = params.botId
    ? and(
        eq(memories.id, params.memoryId),
        eq(memories.ownerId, params.ownerId),
        eq(memories.botId, params.botId),
      )
    : and(
        eq(memories.id, params.memoryId),
        eq(memories.ownerId, params.ownerId),
      );

  const updates: Partial<typeof memories.$inferInsert> = {
    updatedAt: new Date(),
  };

  const contentChanged = params.content !== undefined;
  if (params.content !== undefined) {
    updates.content = params.content;
    updates.embedding = null;
  }
  if (params.category !== undefined) {
    updates.category = params.category;
  }

  const [updated] = await db
    .update(memories)
    .set(updates)
    .where(whereClause)
    .returning(memoryItemSelect);

  if (!updated) {
    return null;
  }

  if (contentChanged) {
    await triggerEmbedMemory(updated.id);
  }

  return updated;
}

export async function deleteMemoryForBot(params: {
  ownerId: string;
  memoryId: string;
  botId?: string;
}): Promise<{ id: string } | null> {
  const whereClause = params.botId
    ? and(
        eq(memories.id, params.memoryId),
        eq(memories.ownerId, params.ownerId),
        eq(memories.botId, params.botId),
      )
    : and(
        eq(memories.id, params.memoryId),
        eq(memories.ownerId, params.ownerId),
      );

  const [deleted] = await db
    .delete(memories)
    .where(whereClause)
    .returning({ id: memories.id });

  return deleted ?? null;
}

export async function searchMemoriesForBot(params: {
  ownerId: string;
  botId: string;
  query: string;
  limit?: number;
  maxDistance?: number;
}): Promise<SearchedMemoryItem[]> {
  const trimmedQuery = params.query.trim();
  if (!trimmedQuery) {
    return [];
  }

  const limit = params.limit ?? 6;
  const maxDistance = params.maxDistance ?? 0.45;

  const { embedding: queryEmbedding } = await embed({
    model: google.embedding(MEMORY_EMBEDDING_MODEL),
    value: trimmedQuery,
    providerOptions: {
      google: {
        outputDimensionality: MEMORY_EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_QUERY",
      },
    },
  });

  const distance = cosineDistance(memories.embedding, queryEmbedding);

  const rows = await db
    .select({
      id: memories.id,
      content: memories.content,
      category: memories.category,
      distance,
      updatedAt: memories.updatedAt,
    })
    .from(memories)
    .where(
      and(
        eq(memories.ownerId, params.ownerId),
        eq(memories.botId, params.botId),
        isNotNull(memories.embedding),
        lte(distance, maxDistance),
      ),
    )
    .orderBy(asc(distance))
    .limit(limit);

  return rows.map((row) => ({
    ...row,
    distance: Number(row.distance),
  }));
}
