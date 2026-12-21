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
        "Proactively save a long-term memory about the user or their work without waiting to be asked. Call this automatically whenever the user explains how something works, shares project/system context, teaches domain rules, or states facts, preferences, goals, standing instructions, or decisions.",
      inputSchema: z.object({
        content: z
          .string()
          .min(1)
          .max(2000)
          .describe(
            "Concise, self-contained statement capturing the fact or explanation (e.g. 'User's checkout flow uses Stripe webhooks to unlock workspace seats' or 'User prefers TypeScript with Drizzle ORM').",
          ),
        category: memoryCategorySchema
          .default("fact")
          .describe("Category that best fits this memory."),
      }),
      execute: async ({ content, category }) => {
        try {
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
        } catch (error) {
          console.error("saveMemory tool failed:", error);
          return { saved: false, error: "Could not save memory." };
        }
      },
    }),

    updateMemory: tool({
      description:
        "Proactively update an existing memory by its memoryId whenever the user's new explanation refines, updates, or supersedes previously stored information. Prefer updating over creating duplicate memories.",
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
        try {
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
        } catch (error) {
          console.error("updateMemory tool failed:", error);
          return { updated: false, error: "Could not update memory." };
        }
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
        try {
          const deleted = await deleteMemoryForBot({
            ownerId: context.ownerId,
            botId: context.botId,
            memoryId,
          });

          if (!deleted) {
            return { deleted: false, error: "Memory not found." };
          }

          return { deleted: true, memoryId: deleted.id };
        } catch (error) {
          console.error("deleteMemory tool failed:", error);
          return { deleted: false, error: "Could not delete memory." };
        }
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
        try {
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
        } catch (error) {
          console.error("searchMemories tool failed:", error);
          return {
            count: 0,
            memories: [],
            error: "Could not search memories.",
          };
        }
      },
    }),
  };
}
