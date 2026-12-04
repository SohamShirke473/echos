import "server-only";

import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { bots } from "@/db/schema";
import {
  addMemoryInputSchema,
  deleteMemoryInputSchema,
  type MemoryContext,
  type MemoryRecord,
  memoryRecordSchema,
  searchMemoriesInputSchema,
  updateMemoryInputSchema,
} from "./schema";

const memoryListSchema = memoryRecordSchema.array();

function ownedBot(context: MemoryContext) {
  return and(eq(bots.id, context.botId), eq(bots.userId, context.userId));
}

function invalidInputMessage(error: { issues: Array<{ message: string }> }) {
  return error.issues[0]?.message ?? "The memory request is invalid.";
}

export type MemoryMutationResult =
  | { success: true; memory: MemoryRecord }
  | { success: false; error: string };

export type MemorySearchResult =
  | { success: true; memories: MemoryRecord[] }
  | { success: false; error: string };

export async function addMemory(
  context: MemoryContext,
  input: unknown,
): Promise<MemoryMutationResult> {
  const parsed = addMemoryInputSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: invalidInputMessage(parsed.error) };
  }

  const timestamp = new Date().toISOString();
  const fingerprint = JSON.stringify([
    context.botId,
    context.chatId,
    context.messageId,
    parsed.data.type,
    parsed.data.content,
  ]);
  const memory = memoryRecordSchema.parse({
    id: `mem_${createHash("sha256").update(fingerprint).digest("hex")}`,
    content: parsed.data.content,
    type: parsed.data.type,
    metadata: {
      chat_id: context.chatId,
      message_id: context.messageId,
      confidence: parsed.data.confidence,
      importance: parsed.data.importance,
    },
    created_at: timestamp,
    updated_at: timestamp,
  });

  const [bot] = await db
    .update(bots)
    .set({
      memory: sql`CASE
        WHEN EXISTS (
          SELECT 1
          FROM jsonb_array_elements(${bots.memory}) AS existing(memory_item)
          WHERE existing.memory_item->>'id' = ${memory.id}
        ) THEN ${bots.memory}
        ELSE ${bots.memory} || ${JSON.stringify([memory])}::jsonb
      END`,
    })
    .where(ownedBot(context))
    .returning({ memory: bots.memory });

  if (!bot) {
    return { success: false, error: "Memory access is not available." };
  }

  const savedMemory = bot.memory.find((item) => item.id === memory.id);

  if (!savedMemory) {
    return { success: false, error: "Memory access is not available." };
  }

  return { success: true, memory: memoryRecordSchema.parse(savedMemory) };
}

export async function searchMemories(
  context: MemoryContext,
  input: unknown,
): Promise<MemorySearchResult> {
  const parsed = searchMemoriesInputSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: invalidInputMessage(parsed.error) };
  }

  const [bot] = await db
    .select({ memory: bots.memory })
    .from(bots)
    .where(ownedBot(context))
    .limit(1);

  if (!bot) {
    return { success: false, error: "Memory access is not available." };
  }

  const memories = memoryListSchema.parse(bot.memory);
  const query = parsed.data.query?.toLocaleLowerCase();
  const filtered = memories
    .filter(
      (memory) => !query || memory.content.toLocaleLowerCase().includes(query),
    )
    .filter((memory) => !parsed.data.type || memory.type === parsed.data.type)
    .sort(
      (left, right) =>
        right.metadata.importance - left.metadata.importance ||
        right.updated_at.localeCompare(left.updated_at),
    )
    .slice(0, parsed.data.limit);

  return { success: true, memories: filtered };
}

export async function updateMemory(
  context: MemoryContext,
  input: unknown,
): Promise<MemoryMutationResult> {
  const parsed = updateMemoryInputSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: invalidInputMessage(parsed.error) };
  }

  const { memory_id: memoryId, ...fields } = parsed.data;
  const timestamp = new Date().toISOString();
  const jsonPatch: Record<string, string> = { updated_at: timestamp };
  const metadataPatch: Record<string, number> = {};

  if (fields.content !== undefined) {
    jsonPatch.content = fields.content;
  }

  if (fields.type !== undefined) {
    jsonPatch.type = fields.type;
  }

  if (fields.confidence !== undefined) {
    metadataPatch.confidence = fields.confidence;
  }

  if (fields.importance !== undefined) {
    metadataPatch.importance = fields.importance;
  }

  const [bot] = await db
    .update(bots)
    .set({
      memory: sql`(
        SELECT COALESCE(
          jsonb_agg(
            CASE
              WHEN memory_rows.memory_item->>'id' = ${memoryId} THEN
                (memory_rows.memory_item || ${JSON.stringify(jsonPatch)}::jsonb)
                || jsonb_build_object(
                  'metadata',
                  COALESCE(memory_rows.memory_item->'metadata', '{}'::jsonb)
                    || ${JSON.stringify(metadataPatch)}::jsonb
                )
              ELSE memory_rows.memory_item
            END
            ORDER BY memory_rows.ordinal
          ),
          '[]'::jsonb
        )
        FROM jsonb_array_elements(${bots.memory})
          WITH ORDINALITY AS memory_rows(memory_item, ordinal)
      )`,
    })
    .where(
      and(
        ownedBot(context),
        sql`EXISTS (
          SELECT 1
          FROM jsonb_array_elements(${bots.memory}) AS candidates(memory_item)
          WHERE candidates.memory_item->>'id' = ${memoryId}
        )`,
      ),
    )
    .returning({ memory: bots.memory });

  const memory = bot?.memory.find((item) => item.id === memoryId);

  if (!memory) {
    return { success: false, error: "Memory not found for this bot." };
  }

  return { success: true, memory: memoryRecordSchema.parse(memory) };
}

export async function deleteMemory(
  context: MemoryContext,
  input: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  const parsed = deleteMemoryInputSchema.safeParse(input);

  if (!parsed.success) {
    return { success: false, error: invalidInputMessage(parsed.error) };
  }

  const [bot] = await db
    .update(bots)
    .set({
      memory: sql`(
        SELECT COALESCE(
          jsonb_agg(memory_rows.memory_item ORDER BY memory_rows.ordinal),
          '[]'::jsonb
        )
        FROM jsonb_array_elements(${bots.memory})
          WITH ORDINALITY AS memory_rows(memory_item, ordinal)
        WHERE memory_rows.memory_item->>'id' <> ${parsed.data.memory_id}
      )`,
    })
    .where(
      and(
        ownedBot(context),
        sql`EXISTS (
          SELECT 1
          FROM jsonb_array_elements(${bots.memory}) AS candidates(memory_item)
          WHERE candidates.memory_item->>'id' = ${parsed.data.memory_id}
        )`,
      ),
    )
    .returning({ id: bots.id });

  if (!bot) {
    return { success: false, error: "Memory not found for this bot." };
  }

  return { success: true };
}
