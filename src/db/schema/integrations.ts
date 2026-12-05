import {
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-orm/zod";
import { nanoid } from "nanoid";
import type * as z from "zod";
import { bots } from "./bots";

export const connectionStatus = pgEnum("connection_status", [
  "INITIALIZING",
  "INITIATED",
  "ACTIVE",
  "FAILED",
  "EXPIRED",
  "INACTIVE",
  "REVOKED",
]);

/**
 * The owner's connection registry. Composio remains the source of truth for
 * authentication; this table caches the connection so bots can reference a
 * stable local id and the UI can render without a remote round trip.
 */
export const connections = pgTable(
  "connections",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    toolkitSlug: text("toolkit_slug").notNull(),
    toolkitName: text("toolkit_name").notNull(),
    toolkitLogo: text("toolkit_logo"),
    connectedAccountId: text("connected_account_id").notNull(),
    authConfigId: text("auth_config_id"),
    status: connectionStatus("status").notNull().default("INITIATED"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("connections_user_toolkit_idx").on(
      table.userId,
      table.toolkitSlug,
    ),
    index("connections_user_id_idx").on(table.userId),
  ],
);

/**
 * Explicit per-bot allowlist. A bot only receives Composio tools for
 * connections listed here, and no rows means no app access at all.
 */
export const botConnections = pgTable(
  "bot_connections",
  {
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.connectionId] }),
    index("bot_connections_connection_id_idx").on(table.connectionId),
  ],
);

/**
 * Cached Composio session per bot. The signature captures the exact toolkits
 * and connected accounts the session was scoped to, so a grant change can
 * refresh the session without leaking access.
 */
export const botComposioSessions = pgTable("bot_composio_sessions", {
  botId: text("bot_id")
    .primaryKey()
    .references(() => bots.id, { onDelete: "cascade" }),
  sessionId: text("session_id").notNull(),
  signature: text("signature").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertConnectionSchema = createInsertSchema(connections, {
  userId: (schema) => schema.min(1),
  toolkitSlug: (schema) => schema.min(1),
  toolkitName: (schema) => schema.min(1),
  connectedAccountId: (schema) => schema.min(1),
});

export const selectConnectionSchema = createSelectSchema(connections);
export const insertBotConnectionSchema = createInsertSchema(botConnections);
export const selectBotConnectionSchema = createSelectSchema(botConnections);
export const insertBotComposioSessionSchema =
  createInsertSchema(botComposioSessions);
export const selectBotComposioSessionSchema =
  createSelectSchema(botComposioSessions);

export type Connection = z.infer<typeof selectConnectionSchema>;
export type InsertConnection = z.infer<typeof insertConnectionSchema>;
export type ConnectionStatus = Connection["status"];
export type BotConnection = z.infer<typeof selectBotConnectionSchema>;
export type BotComposioSession = z.infer<typeof selectBotComposioSessionSchema>;
