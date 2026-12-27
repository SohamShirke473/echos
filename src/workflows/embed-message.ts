import { google } from "@ai-sdk/google";
import { embed } from "ai";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { messages } from "@/db/schema";
import {
  MESSAGE_EMBEDDING_DIMENSIONS,
  MESSAGE_EMBEDDING_MODEL,
} from "@/modules/chat/constants";
import {
  extractMessageSearchText,
  shouldEmbedSearchText,
} from "@/modules/chat/message-text";

async function embedMessageStep(messageId: string) {
  "use step";

  const [row] = await db
    .select({
      id: messages.id,
      parts: messages.parts,
      searchText: messages.searchText,
    })
    .from(messages)
    .where(eq(messages.id, messageId))
    .limit(1);

  if (!row) {
    return { status: "skipped" as const, reason: "not-found", messageId };
  }

  const text = (row.searchText ?? extractMessageSearchText(row.parts)).trim();

  if (!shouldEmbedSearchText(text)) {
    return { status: "skipped" as const, reason: "trivial", messageId };
  }

  const { embedding } = await embed({
    model: google.embedding(MESSAGE_EMBEDDING_MODEL),
    value: text,
    providerOptions: {
      google: {
        outputDimensionality: MESSAGE_EMBEDDING_DIMENSIONS,
        taskType: "RETRIEVAL_DOCUMENT",
      },
    },
  });

  await db
    .update(messages)
    .set({
      searchText: text,
      embedding,
    })
    .where(eq(messages.id, messageId));

  return {
    status: "embedded" as const,
    messageId,
    dimensions: embedding.length,
  };
}

export async function embedMessageWorkflow(messageId: string) {
  "use workflow";

  return await embedMessageStep(messageId);
}
