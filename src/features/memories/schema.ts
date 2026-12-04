import { z } from "zod";

export const memoryTypeSchema = z.enum([
  "preference",
  "fact",
  "goal",
  "project",
  "instruction",
  "relationship",
  "event",
  "note",
]);

export const memoryMetadataSchema = z.object({
  chat_id: z.string().min(1).nullable(),
  message_id: z.string().min(1).nullable(),
  confidence: z.number().min(0).max(1),
  importance: z.number().min(0).max(1),
});

export const memoryRecordSchema = z.object({
  id: z.string().startsWith("mem_"),
  content: z.string().trim().min(1),
  type: memoryTypeSchema,
  metadata: memoryMetadataSchema,
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
});

export const addMemoryInputSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  type: memoryTypeSchema.default("fact"),
  confidence: z.number().min(0).max(1).default(0.8),
  importance: z.number().min(0).max(1).default(0.5),
});

export const searchMemoriesInputSchema = z.object({
  query: z.string().trim().min(1).max(200).optional(),
  type: memoryTypeSchema.optional(),
  limit: z.number().int().min(1).max(50).default(10),
});

export const updateMemoryInputSchema = z
  .object({
    memory_id: z.string().startsWith("mem_"),
    content: z.string().trim().min(1).max(2000).optional(),
    type: memoryTypeSchema.optional(),
    confidence: z.number().min(0).max(1).optional(),
    importance: z.number().min(0).max(1).optional(),
  })
  .refine(
    ({ content, type, confidence, importance }) =>
      content !== undefined ||
      type !== undefined ||
      confidence !== undefined ||
      importance !== undefined,
    "Provide at least one field to update.",
  );

export const deleteMemoryInputSchema = z.object({
  memory_id: z.string().startsWith("mem_"),
});

export const memoryContextSchema = z.object({
  botId: z.string().min(1),
  userId: z.string().min(1),
  chatId: z.string().min(1),
  messageId: z.string().min(1),
});

export type MemoryRecord = z.infer<typeof memoryRecordSchema>;
export type MemoryType = z.infer<typeof memoryTypeSchema>;
export type MemoryContext = z.infer<typeof memoryContextSchema>;
