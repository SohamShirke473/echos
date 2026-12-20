import * as z from "zod";
import { type MemoryCategory, memoryCategoryValues } from "./constants";

export { type MemoryCategory, memoryCategoryValues };

export const memoryCategorySchema = z.enum(memoryCategoryValues);

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  fact: "Fact",
  preference: "Preference",
  goal: "Goal",
  instruction: "Instruction",
  context: "Context",
  decision: "Decision",
};

export const memoryIdSchema = z.uuid("Invalid memory ID");
export const botIdSchema = z.uuid("Invalid bot ID");

export const createMemorySchema = z.object({
  botId: botIdSchema,
  content: z
    .string()
    .trim()
    .min(1, "Memory content is required")
    .max(2000, "Memory content must be 2000 characters or fewer"),
  category: memoryCategorySchema.default("fact"),
  sourceChannelId: z.uuid().nullable().optional(),
  sourceMessageId: z.string().min(1).nullable().optional(),
});

export const updateMemorySchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Memory content is required")
      .max(2000, "Memory content must be 2000 characters or fewer")
      .optional(),
    category: memoryCategorySchema.optional(),
  })
  .refine(
    (data) => data.content !== undefined || data.category !== undefined,
    "Provide content or category to update",
  );

export type CreateMemoryInput = z.input<typeof createMemorySchema>;
export type UpdateMemoryInput = z.input<typeof updateMemorySchema>;
