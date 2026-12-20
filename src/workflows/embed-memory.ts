import { google } from "@ai-sdk/google";
import { embed } from "ai";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memories } from "@/db/schema";

export const MEMORY_EMBEDDING_MODEL = "gemini-embedding-001";
export const MEMORY_EMBEDDING_DIMENSIONS = 768;

async function embedMemoryStep(memoryId: string) {
  "use step";

  const [memory] = await db
    .select({
      id: memories.id,
      content: memories.content,
    })
    .from(memories)
    .where(eq(memories.id, memoryId))
    .limit(1);

  if (!memory) {
    return { status: "skipped" as const, memoryId };
  }

  const { embedding } = await embed({
    model: google.embedding(MEMORY_EMBEDDING_MODEL),
    value: memory.content,
    providerOptions: {
      google: {
        outputDimensionality: MEMORY_EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_DOCUMENT",
      },
    },
  });

  await db
    .update(memories)
    .set({
      embedding,
      updatedAt: new Date(),
    })
    .where(eq(memories.id, memoryId));

  return {
    status: "embedded" as const,
    memoryId,
    dimensions: embedding.length,
  };
}

export async function embedMemoryWorkflow(memoryId: string) {
  "use workflow";

  return await embedMemoryStep(memoryId);
}
