import "server-only";

import { and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { start } from "workflow/api";
import { db } from "@/db";
import { channels, chatSessions, messages } from "@/db/schema";
import { compactSessionWorkflow } from "@/workflows/compact-session";
import { embedMessageWorkflow } from "@/workflows/embed-message";
import { deriveSessionTitle, generateMessageId } from "./chat-request";
import { extractMessageSearchText } from "./message-text";
import type { ChatMessageMetadata, ChatUIMessage } from "./types";

const COMPACTION_TOKEN_THRESHOLD = 40_000;
const COMPACTION_MESSAGE_THRESHOLD = 20;

export interface ActiveSessionRecord {
  id: string;
  title: string | null;
  compactedSummary: string | null;
  compactedUpToPosition: number;
}

export async function triggerEmbedMessage(messageId: string): Promise<void> {
  try {
    await start(embedMessageWorkflow, [messageId]);
  } catch (error) {
    console.error(
      `Failed to start embed-message workflow for ${messageId}:`,
      error,
    );
  }
}

export async function triggerCompactSession(sessionId: string): Promise<void> {
  try {
    await start(compactSessionWorkflow, [sessionId]);
  } catch (error) {
    console.error(
      `Failed to start compact-session workflow for ${sessionId}:`,
      error,
    );
  }
}

export async function resolveActiveSession(params: {
  channelId: string;
  requestedSessionId?: string;
}): Promise<
  | { session: ActiveSessionRecord; error?: undefined }
  | { session?: undefined; error: { status: number; message: string } }
> {
  if (params.requestedSessionId) {
    const [found] = await db
      .select({
        id: chatSessions.id,
        title: chatSessions.title,
        compactedSummary: chatSessions.compactedSummary,
        compactedUpToPosition: chatSessions.compactedUpToPosition,
      })
      .from(chatSessions)
      .where(
        and(
          eq(chatSessions.id, params.requestedSessionId),
          eq(chatSessions.channelId, params.channelId),
        ),
      )
      .limit(1);

    if (!found) {
      return { error: { status: 404, message: "Session not found" } };
    }
    return { session: found };
  }

  const [latestSession] = await db
    .select({
      id: chatSessions.id,
      title: chatSessions.title,
      compactedSummary: chatSessions.compactedSummary,
      compactedUpToPosition: chatSessions.compactedUpToPosition,
    })
    .from(chatSessions)
    .where(eq(chatSessions.channelId, params.channelId))
    .orderBy(desc(chatSessions.updatedAt))
    .limit(1);

  if (latestSession) {
    return { session: latestSession };
  }

  const [created] = await db
    .insert(chatSessions)
    .values({
      channelId: params.channelId,
      title: null,
    })
    .returning({
      id: chatSessions.id,
      title: chatSessions.title,
      compactedSummary: chatSessions.compactedSummary,
      compactedUpToPosition: chatSessions.compactedUpToPosition,
    });

  if (!created) {
    return {
      error: { status: 500, message: "Failed to resolve chat session" },
    };
  }

  return { session: created };
}

export async function persistUserMessage(params: {
  channelId: string;
  session: ActiveSessionRecord;
  userId: string;
  requestedId?: string;
  parts: ChatUIMessage["parts"];
  userText: string;
  mentionedBotIds: string[];
}): Promise<string | null> {
  const searchText = extractMessageSearchText(params.parts);
  let insertedUserMessageId: string | null = null;

  await db.transaction(async (tx) => {
    await tx
      .select({ id: channels.id })
      .from(channels)
      .where(eq(channels.id, params.channelId))
      .for("update");

    const existing = params.requestedId
      ? await tx.query.messages.findFirst({
          where: { id: params.requestedId },
          columns: { id: true, channelId: true },
        })
      : null;

    if (existing?.channelId === params.channelId) {
      return;
    }

    const messageId =
      params.requestedId && !existing
        ? params.requestedId
        : generateMessageId();

    const [posRow] = await tx
      .select({
        maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
      })
      .from(messages)
      .where(eq(messages.channelId, params.channelId));

    const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

    await tx
      .insert(messages)
      .values({
        id: messageId,
        channelId: params.channelId,
        sessionId: params.session.id,
        position: nextPosition,
        role: "user",
        senderUserId: params.userId,
        senderBotId: null,
        parts: params.parts,
        searchText: searchText || null,
        mentionedBotIds: params.mentionedBotIds,
        metadata: null,
      })
      .onConflictDoNothing();

    insertedUserMessageId = messageId;

    await tx
      .update(chatSessions)
      .set({
        updatedAt: new Date(),
        ...(!params.session.title
          ? { title: deriveSessionTitle(params.userText) }
          : {}),
      })
      .where(eq(chatSessions.id, params.session.id));

    await tx
      .update(channels)
      .set({ updatedAt: new Date() })
      .where(eq(channels.id, params.channelId));
  });

  if (insertedUserMessageId) {
    void triggerEmbedMessage(insertedUserMessageId);
  }

  return insertedUserMessageId;
}

export async function loadUncompactedMessages(params: {
  channelId: string;
  sessionId: string;
  compactedUpToPosition: number;
}): Promise<ChatUIMessage[]> {
  const [oldestSession] = await db
    .select({ id: chatSessions.id })
    .from(chatSessions)
    .where(eq(chatSessions.channelId, params.channelId))
    .orderBy(asc(chatSessions.createdAt))
    .limit(1);

  const includeLegacyMessages = oldestSession?.id === params.sessionId;

  const storedRows = await db
    .select({
      id: messages.id,
      role: messages.role,
      parts: messages.parts,
      senderBotId: messages.senderBotId,
      metadata: messages.metadata,
    })
    .from(messages)
    .where(
      and(
        eq(messages.channelId, params.channelId),
        includeLegacyMessages
          ? or(
              eq(messages.sessionId, params.sessionId),
              isNull(messages.sessionId),
            )
          : eq(messages.sessionId, params.sessionId),
        gt(messages.position, params.compactedUpToPosition),
      ),
    )
    .orderBy(asc(messages.position));

  return storedRows.map((row) => {
    const existingMeta =
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as ChatMessageMetadata)
        : {};

    return {
      id: row.id,
      role: row.role,
      parts: row.parts,
      metadata: {
        ...existingMeta,
        ...(row.senderBotId ? { senderBotId: row.senderBotId } : {}),
      },
    };
  });
}

export async function persistAssistantMessage(params: {
  channelId: string;
  sessionId: string;
  messageId: string;
  role: ChatUIMessage["role"];
  senderBotId: string;
  parts: ChatUIMessage["parts"];
  mentionedBotIds: string[];
  metadata?: ChatMessageMetadata;
}): Promise<void> {
  const replySearchText = extractMessageSearchText(params.parts);

  await db.transaction(async (tx) => {
    await tx
      .select({ id: channels.id })
      .from(channels)
      .where(eq(channels.id, params.channelId))
      .for("update");

    const [posRow] = await tx
      .select({
        maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
      })
      .from(messages)
      .where(eq(messages.channelId, params.channelId));

    const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

    await tx
      .insert(messages)
      .values({
        id: params.messageId,
        channelId: params.channelId,
        sessionId: params.sessionId,
        position: nextPosition,
        role: params.role,
        senderUserId: null,
        senderBotId: params.senderBotId,
        parts: params.parts,
        searchText: replySearchText || null,
        mentionedBotIds: params.mentionedBotIds,
        metadata: {
          ...(params.metadata ?? {}),
          senderBotId: params.senderBotId,
        },
      })
      .onConflictDoUpdate({
        target: messages.id,
        set: {
          parts: params.parts,
          searchText: replySearchText || null,
          mentionedBotIds: params.mentionedBotIds,
          metadata: {
            ...(params.metadata ?? {}),
            senderBotId: params.senderBotId,
          },
        },
      });

    await tx
      .update(chatSessions)
      .set({ updatedAt: new Date() })
      .where(eq(chatSessions.id, params.sessionId));

    await tx
      .update(channels)
      .set({ updatedAt: new Date() })
      .where(eq(channels.id, params.channelId));
  });

  void triggerEmbedMessage(params.messageId);
}

export async function recordSessionUsageAndMaybeCompact(params: {
  sessionId: string;
  lastInputTokens: number;
  tokenUsageSnapshot: unknown;
  uncompactedMessageCount: number;
}): Promise<void> {
  await db
    .update(chatSessions)
    .set({
      lastInputTokens: params.lastInputTokens,
      tokenUsageSnapshot: params.tokenUsageSnapshot,
      updatedAt: new Date(),
    })
    .where(eq(chatSessions.id, params.sessionId))
    .catch((error) => {
      console.error("Failed to persist session token usage:", error);
    });

  if (
    params.lastInputTokens >= COMPACTION_TOKEN_THRESHOLD ||
    params.uncompactedMessageCount >= COMPACTION_MESSAGE_THRESHOLD
  ) {
    void triggerCompactSession(params.sessionId);
  }
}
