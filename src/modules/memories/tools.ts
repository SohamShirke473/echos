import "server-only";

import { tool } from "ai";
import * as z from "zod";
import { memoryCategorySchema } from "./schema";
import {
  createMemoryForBot,
  deleteMemoryForBot,
  searchMemoriesForBot,
  updateMemoryForBot,
} from "./service";

export function createMemoryTools(context: {
  ownerId: string;
  botId: string;
  channelId: string;
  sourceMessageId?: string | null;
}) {
  return {
    saveMemory: tool({
      description:
        "Save a new long-term memory about the user for this bot. Only save durable facts, preferences, goals, standing instructions, project context, or decisions—never transient small talk.",
      inputSchema: z.object({
        content: z
          .string()
          .min(1)
          .max(2000)
          .describe(
            "Concise, self-contained statement to remember (e.g. 'User prefers TypeScript with Drizzle ORM').",
          ),
        category: memoryCategorySchema
          .default("fact")
          .describe("Category that best fits this memory."),
      }),
      execute: async ({ content, category }) => {
        const created = await createMemoryForBot({
          ownerId: context.ownerId,
          botId: context.botId,
          content: content.trim(),
          category,
          sourceChannelId: context.channelId,
          sourceMessageId: context.sourceMessageId ?? null,
        });

        if (!created) {
          return { saved: false, error: "Could not save memory." };
        }

        return {
          saved: true,
          memoryId: created.id,
          category: created.category,
          content: created.content,
        };
      },
    }),

    updateMemory: tool({
      description:
        "Update an existing memory by its memoryId when previously stored information has changed or needs clarification. Prefer updating over creating duplicate memories.",
      inputSchema: z.object({
        memoryId: z
          .uuid()
          .describe("The UUID of the existing memory to update."),
        content: z
          .string()
          .min(1)
          .max(2000)
          .optional()
          .describe("Updated memory statement."),
        category: memoryCategorySchema
          .optional()
          .describe("Updated category, if changed."),
      }),
      execute: async ({ memoryId, content, category }) => {
        const updated = await updateMemoryForBot({
          ownerId: context.ownerId,
          botId: context.botId,
          memoryId,
          content: content?.trim(),
          category,
        });

        if (!updated) {
          return { updated: false, error: "Memory not found." };
        }

        return {
          updated: true,
          memoryId: updated.id,
          category: updated.category,
          content: updated.content,
        };
      },
    }),

    deleteMemory: tool({
      description:
        "Delete an existing memory by its memoryId when it is outdated, contradicted, or the user asks you to forget it.",
      inputSchema: z.object({
        memoryId: z
          .uuid()
          .describe("The UUID of the existing memory to delete."),
      }),
      execute: async ({ memoryId }) => {
        const deleted = await deleteMemoryForBot({
          ownerId: context.ownerId,
          botId: context.botId,
          memoryId,
        });

        if (!deleted) {
          return { deleted: false, error: "Memory not found." };
        }

        return { deleted: true, memoryId: deleted.id };
      },
    }),

    searchMemories: tool({
      description:
        "Semantically search this bot's saved long-term memories when you need to recall past facts, preferences, or decisions not already shown in your context.",
      inputSchema: z.object({
        query: z
          .string()
          .min(1)
          .max(500)
          .describe("Natural language search query for relevant memories."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(10)
          .default(5)
          .describe("Maximum number of memories to retrieve."),
      }),
      execute: async ({ query, limit }) => {
        const results = await searchMemoriesForBot({
          ownerId: context.ownerId,
          botId: context.botId,
          query,
          limit,
        });

        return {
          count: results.length,
          memories: results.map((item) => ({
            memoryId: item.id,
            category: item.category,
            content: item.content,
          })),
        };
      },
    }),
  };
}
