import type { UIMessage } from "ai";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import { bots } from "./bots";
import { channels, chatSessions } from "./channels";

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => channels.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").references(() => chatSessions.id, {
      onDelete: "cascade",
    }),
    position: integer("position").notNull(),
    role: text("role").$type<"user" | "assistant" | "system">().notNull(),
    senderUserId: text("sender_user_id"),
    senderBotId: uuid("sender_bot_id").references(() => bots.id, {
      onDelete: "set null",
    }),
    parts: jsonb("parts").$type<UIMessage["parts"]>().notNull(),
    searchText: text("search_text"),
    embedding: vector("embedding", { dimensions: 768 }),
    mentionedBotIds: jsonb("mentioned_bot_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("messages_channel_id_position_idx").on(
      table.channelId,
      table.position,
    ),
    index("messages_session_id_position_idx").on(
      table.sessionId,
      table.position,
    ),
    index("messages_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export type MessageRow = typeof messages.$inferSelect;
export type NewMessageRow = typeof messages.$inferInsert;
