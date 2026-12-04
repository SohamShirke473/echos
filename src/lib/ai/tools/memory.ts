import "server-only";

import { tool } from "ai";
import {
  addMemory,
  deleteMemory,
  searchMemories,
  updateMemory,
} from "@/features/memories/data";
import {
  addMemoryInputSchema,
  deleteMemoryInputSchema,
  memoryContextSchema,
  searchMemoriesInputSchema,
  updateMemoryInputSchema,
} from "@/features/memories/schema";

export function createMemoryTools() {
  return {
    add_memory: tool({
      description:
        "Save a durable, useful fact about the owner for this bot to remember. Use for an explicit request to remember something or a lasting preference, goal, project, or fact. Do not save transient details, secrets, or sensitive information. Search first to avoid duplicates, and make the content self-contained.",
      inputSchema: addMemoryInputSchema,
      contextSchema: memoryContextSchema,
      execute: (input, { context }) => addMemory(context, input),
    }),
    search_memories: tool({
      description:
        "Search this bot's private memories by text and/or type. Search before relying on a specific remembered detail, and before updating or deleting a memory. Omit query and type to list the most important memories.",
      inputSchema: searchMemoriesInputSchema,
      contextSchema: memoryContextSchema,
      execute: (input, { context }) => searchMemories(context, input),
    }),
    update_memory: tool({
      description:
        "Update an existing memory for this bot. Search first and use the exact memory_id returned by search_memories. Use this for corrections or changed durable information instead of creating a duplicate.",
      inputSchema: updateMemoryInputSchema,
      contextSchema: memoryContextSchema,
      execute: (input, { context }) => updateMemory(context, input),
    }),
    delete_memory: tool({
      description:
        "Delete one of this bot's memories only when the owner asks to forget it or it is clearly obsolete. Search first and use the exact memory_id returned by search_memories; never delete a different or ambiguous memory.",
      inputSchema: deleteMemoryInputSchema,
      contextSchema: memoryContextSchema,
      execute: (input, { context }) => deleteMemory(context, input),
    }),
  };
}
