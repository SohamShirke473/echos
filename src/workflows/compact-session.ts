import { google } from "@ai-sdk/google";
import {
  convertToModelMessages,
  createSummaryMessage,
  extractSummary,
  generateText,
  mapToolResults,
  type UIMessage,
} from "ai";
import { and, asc, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { chatSessions, messages } from "@/db/schema";
import {
  DEFAULT_MODEL,
  sanitizeAssistantParts,
} from "@/modules/chat/constants";

const KEEP_RECENT_EXCHANGES = 3;
const MIN_MESSAGES_TO_COMPACT = 12;
const COMPACTION_TOOL_OUTPUT_MAX_CHARS = 800;

async function compactSessionStep(sessionId: string) {
  "use step";

  const [session] = await db
    .select({
      id: chatSessions.id,
      channelId: chatSessions.channelId,
      compactedSummary: chatSessions.compactedSummary,
      compactedUpToPosition: chatSessions.compactedUpToPosition,
    })
    .from(chatSessions)
    .where(eq(chatSessions.id, sessionId))
    .limit(1);

  if (!session) {
    return { status: "skipped" as const, reason: "session-not-found" };
  }

  const [oldestSession] = await db
    .select({ id: chatSessions.id })
    .from(chatSessions)
    .where(eq(chatSessions.channelId, session.channelId))
    .orderBy(asc(chatSessions.createdAt))
    .limit(1);

  const includeLegacyMessages = oldestSession?.id === session.id;

  const uncompactedRows = await db
    .select({
      id: messages.id,
      position: messages.position,
      role: messages.role,
      parts: messages.parts,
    })
    .from(messages)
    .where(
      and(
        eq(messages.channelId, session.channelId),
        includeLegacyMessages
          ? or(eq(messages.sessionId, session.id), isNull(messages.sessionId))
          : eq(messages.sessionId, session.id),
        gt(messages.position, session.compactedUpToPosition),
      ),
    )
    .orderBy(asc(messages.position));

  if (uncompactedRows.length < MIN_MESSAGES_TO_COMPACT) {
    return {
      status: "skipped" as const,
      reason: "below-threshold",
      count: uncompactedRows.length,
    };
  }

  let splitIndex = uncompactedRows.length - KEEP_RECENT_EXCHANGES * 2;
  while (splitIndex > 0 && uncompactedRows[splitIndex]?.role !== "user") {
    splitIndex -= 1;
  }

  const rowsToCompact = uncompactedRows.slice(0, splitIndex);
  const keptRows = uncompactedRows.slice(splitIndex);
  if (rowsToCompact.length === 0 || keptRows.length === 0) {
    return { status: "skipped" as const, reason: "nothing-to-compact" };
  }

  const newCompactedUpToPosition = rowsToCompact.at(-1)?.position;
  if (
    newCompactedUpToPosition === undefined ||
    newCompactedUpToPosition <= session.compactedUpToPosition
  ) {
    return { status: "skipped" as const, reason: "watermark-unchanged" };
  }

  const uiMessagesToCompact: UIMessage[] = rowsToCompact
    .map((row) => ({
      id: row.id,
      role: row.role,
      parts:
        row.role === "assistant"
          ? sanitizeAssistantParts(row.parts)
          : row.parts,
    }))
    .filter((msg) => !(msg.role === "assistant" && msg.parts.length === 0));

  if (uiMessagesToCompact.length === 0) {
    return { status: "skipped" as const, reason: "too-few-after-sanitize" };
  }

  const rawModelMessages = await convertToModelMessages(uiMessagesToCompact);
  const trimmedModelMessages = mapToolResults(
    rawModelMessages,
    ({ output }) => {
      if (
        output.type === "text" &&
        output.value.length > COMPACTION_TOOL_OUTPUT_MAX_CHARS
      ) {
        return {
          type: "text",
          value: `${output.value.slice(0, COMPACTION_TOOL_OUTPUT_MAX_CHARS)}\n...[truncated]`,
        };
      }
      if (output.type === "json") {
        const serialized = JSON.stringify(output.value);
        if (
          serialized &&
          serialized.length > COMPACTION_TOOL_OUTPUT_MAX_CHARS
        ) {
          return {
            type: "text",
            value: `${serialized.slice(0, COMPACTION_TOOL_OUTPUT_MAX_CHARS)}\n...[truncated]`,
          };
        }
      }
    },
  );

  const historyWithSummary = session.compactedSummary
    ? [createSummaryMessage(session.compactedSummary), ...trimmedModelMessages]
    : trimmedModelMessages;

  const { summary: previousSummary, messages: toSummarize } =
    extractSummary(historyWithSummary);

  if (toSummarize.length === 0) {
    return { status: "skipped" as const, reason: "only-previous-summary" };
  }

  const summaryResult = await generateText({
    model: google(DEFAULT_MODEL),
    instructions: [
      "Maintain a concise, factual running summary of this conversation.",
      "Preserve:",
      "- The user's goals and current task",
      "- Key decisions made and conclusions reached",
      "- Important facts, names, URLs, IDs, or technical details",
      "- Open questions or next steps",
      "Drop greetings, filler, and verbose raw tool outputs. Keep it under 350 words using tight bullet points.",
    ].join("\n"),
    messages: [
      ...(previousSummary ? [previousSummary] : []),
      ...toSummarize,
      {
        role: "user",
        content: "Produce the updated conversation summary.",
      },
    ],
  });

  const nextSummary = summaryResult.text.trim();
  if (!nextSummary) {
    return { status: "skipped" as const, reason: "empty-summary" };
  }

  await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        id: chatSessions.id,
        compactedUpToPosition: chatSessions.compactedUpToPosition,
      })
      .from(chatSessions)
      .where(eq(chatSessions.id, sessionId))
      .for("update");

    if (!locked || newCompactedUpToPosition <= locked.compactedUpToPosition) {
      return;
    }

    await tx
      .update(chatSessions)
      .set({
        compactedSummary: nextSummary,
        compactedUpToPosition: newCompactedUpToPosition,
      })
      .where(eq(chatSessions.id, sessionId));
  });

  return {
    status: "compacted" as const,
    sessionId,
    compactedUpToPosition: newCompactedUpToPosition,
    summarizedMessages: rowsToCompact.length,
  };
}

export async function compactSessionWorkflow(sessionId: string) {
  "use workflow";

  return await compactSessionStep(sessionId);
}
