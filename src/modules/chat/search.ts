import "server-only";

import { google } from "@ai-sdk/google";
import { embed, tool } from "ai";
import {
  and,
  cosineDistance,
  desc,
  eq,
  ilike,
  isNotNull,
  lte,
} from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bots, channels, chatSessions, messages } from "@/db/schema";
import {
  MESSAGE_EMBEDDING_DIMENSIONS,
  MESSAGE_EMBEDDING_MODEL,
} from "./constants";

const DEFAULT_LIMIT = 8;
const MAX_COSINE_DISTANCE = 0.55;
const SNIPPET_MAX_CHARS = 220;

export interface SearchedMessageItem {
  id: string;
  channelId: string;
  sessionId: string | null;
  channelType: "dm" | "group";
  channelName: string;
  botAvatarSeed: string | null;
  sessionTitle: string | null;
  role: "user" | "assistant" | "system";
  senderBotId: string | null;
  position: number;
  snippet: string;
  createdAt: Date;
  matchType: "semantic" | "keyword";
  distance?: number;
}

function buildSnippet(text: string, query: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= SNIPPET_MAX_CHARS) {
    return cleaned;
  }

  const lowerText = cleaned.toLowerCase();
  const lowerQuery = query.trim().toLowerCase();
  const idx = lowerQuery.length > 0 ? lowerText.indexOf(lowerQuery) : -1;

  if (idx === -1) {
    return `${cleaned.slice(0, SNIPPET_MAX_CHARS)}…`;
  }

  const start = Math.max(0, idx - 60);
  const end = Math.min(cleaned.length, start + SNIPPET_MAX_CHARS);
  return `${start > 0 ? "…" : ""}${cleaned.slice(start, end)}${end < cleaned.length ? "…" : ""}`;
}

export async function searchMessagesForUser(params: {
  ownerId: string;
  query: string;
  channelId?: string;
  sessionId?: string;
  limit?: number;
}): Promise<SearchedMessageItem[]> {
  const query = params.query.trim();
  if (query.length < 2) {
    return [];
  }

  const limit = Math.min(Math.max(params.limit ?? DEFAULT_LIMIT, 1), 20);

  const baseConditions = [
    eq(channels.ownerId, params.ownerId),
    ...(params.channelId ? [eq(messages.channelId, params.channelId)] : []),
    ...(params.sessionId ? [eq(messages.sessionId, params.sessionId)] : []),
  ];

  // 1. Try semantic vector search first
  let semanticResults: SearchedMessageItem[] = [];
  try {
    const { embedding } = await embed({
      model: google.embedding(MESSAGE_EMBEDDING_MODEL),
      value: query,
      providerOptions: {
        google: {
          outputDimensionality: MESSAGE_EMBEDDING_DIMENSIONS,
          taskType: "RETRIEVAL_QUERY",
        },
      },
    });

    const distanceExpr = cosineDistance(messages.embedding, embedding);

    const rows = await db
      .select({
        id: messages.id,
        channelId: messages.channelId,
        sessionId: messages.sessionId,
        channelType: channels.type,
        channelName: channels.name,
        defaultBotName: bots.name,
        defaultBotAvatarSeed: bots.avatarSeed,
        sessionTitle: chatSessions.title,
        role: messages.role,
        senderBotId: messages.senderBotId,
        position: messages.position,
        searchText: messages.searchText,
        createdAt: messages.createdAt,
        distance: distanceExpr,
      })
      .from(messages)
      .innerJoin(channels, eq(messages.channelId, channels.id))
      .leftJoin(bots, eq(channels.defaultBotId, bots.id))
      .leftJoin(chatSessions, eq(messages.sessionId, chatSessions.id))
      .where(
        and(
          ...baseConditions,
          isNotNull(messages.embedding),
          isNotNull(messages.searchText),
          lte(distanceExpr, MAX_COSINE_DISTANCE),
        ),
      )
      .orderBy(distanceExpr, desc(messages.createdAt))
      .limit(limit);

    semanticResults = rows.map((row) => ({
      id: row.id,
      channelId: row.channelId,
      sessionId: row.sessionId,
      channelType: row.channelType,
      channelName:
        row.channelType === "dm"
          ? (row.defaultBotName ?? "Direct Message")
          : (row.channelName ?? "Untitled Group"),
      botAvatarSeed: row.defaultBotAvatarSeed,
      sessionTitle: row.sessionTitle,
      role: row.role,
      senderBotId: row.senderBotId,
      position: row.position,
      snippet: buildSnippet(row.searchText ?? "", query),
      createdAt: row.createdAt,
      matchType: "semantic" as const,
      distance: Number(row.distance),
    }));
  } catch (error) {
    console.error(
      "Semantic message search failed, using keyword fallback:",
      error,
    );
  }

  // 2. Keyword fallback / supplement for exact error codes, IDs, or unembedded messages
  const seenIds = new Set(semanticResults.map((item) => item.id));
  const remaining = limit - semanticResults.length;

  let keywordResults: SearchedMessageItem[] = [];
  if (remaining > 0) {
    const escaped = query.replace(/[\\%_]/g, "\\$&");
    const rows = await db
      .select({
        id: messages.id,
        channelId: messages.channelId,
        sessionId: messages.sessionId,
        channelType: channels.type,
        channelName: channels.name,
        defaultBotName: bots.name,
        defaultBotAvatarSeed: bots.avatarSeed,
        sessionTitle: chatSessions.title,
        role: messages.role,
        senderBotId: messages.senderBotId,
        position: messages.position,
        searchText: messages.searchText,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(channels, eq(messages.channelId, channels.id))
      .leftJoin(bots, eq(channels.defaultBotId, bots.id))
      .leftJoin(chatSessions, eq(messages.sessionId, chatSessions.id))
      .where(
        and(
          ...baseConditions,
          isNotNull(messages.searchText),
          ilike(messages.searchText, `%${escaped}%`),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(remaining + seenIds.size);

    keywordResults = rows
      .filter((row) => !seenIds.has(row.id))
      .slice(0, remaining)
      .map((row) => ({
        id: row.id,
        channelId: row.channelId,
        sessionId: row.sessionId,
        channelType: row.channelType,
        channelName:
          row.channelType === "dm"
            ? (row.defaultBotName ?? "Direct Message")
            : (row.channelName ?? "Untitled Group"),
        botAvatarSeed: row.defaultBotAvatarSeed,
        sessionTitle: row.sessionTitle,
        role: row.role,
        senderBotId: row.senderBotId,
        position: row.position,
        snippet: buildSnippet(row.searchText ?? "", query),
        createdAt: row.createdAt,
        matchType: "keyword" as const,
      }));
  }

  return [...semanticResults, ...keywordResults];
}

export function createChatHistoryTools(params: {
  ownerId: string;
  channelId: string;
  sessionId?: string | null;
}) {
  return {
    searchChatHistory: tool({
      description:
        "Semantically and by keyword search past messages in this conversation (or across all chats with this bot/channel) when you need exact earlier details, links, decisions, or code that are not visible in the current summary or recent turns.",
      inputSchema: z.object({
        query: z
          .string()
          .min(2)
          .max(300)
          .describe("What to search for in earlier messages."),
        scope: z
          .enum(["session", "channel", "all"])
          .default("channel")
          .describe(
            "'session' searches only the current thread, 'channel' searches all threads in this chat, 'all' searches all of the user's chats.",
          ),
        limit: z.number().int().min(1).max(8).default(5),
      }),
      execute: async ({ query, scope, limit }) => {
        const results = await searchMessagesForUser({
          ownerId: params.ownerId,
          query,
          channelId: scope === "all" ? undefined : params.channelId,
          sessionId:
            scope === "session" && params.sessionId
              ? params.sessionId
              : undefined,
          limit,
        });

        if (results.length === 0) {
          return {
            found: 0,
            results: [],
            note: "No matching earlier messages found.",
          };
        }

        return {
          found: results.length,
          results: results.map((item) => ({
            channelName: item.channelName,
            sessionTitle: item.sessionTitle,
            role: item.role,
            createdAt: item.createdAt.toISOString(),
            matchType: item.matchType,
            excerpt: item.snippet,
          })),
        };
      },
    }),
  };
}
