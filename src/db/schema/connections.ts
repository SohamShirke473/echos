import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bots } from "./bots";

export const connectionStatusValues = [
  "pending",
  "active",
  "expired",
  "failed",
] as const;

export type ConnectionStatus = (typeof connectionStatusValues)[number];

export const connectionStatusEnum = pgEnum(
  "connection_status",
  connectionStatusValues,
);

export const connections = pgTable(
  "connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    toolkitSlug: text("toolkit_slug").notNull(),
    displayName: text("display_name").notNull(),
    logoUrl: text("logo_url"),
    composioConnectedAccountId: text("composio_connected_account_id"),
    composioAuthConfigId: text("composio_auth_config_id"),
    status: connectionStatusEnum("status").notNull().default("pending"),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("connections_owner_id_idx").on(table.ownerId),
    index("connections_owner_toolkit_idx").on(table.ownerId, table.toolkitSlug),
    uniqueIndex("connections_composio_account_id_idx").on(
      table.composioConnectedAccountId,
    ),
  ],
);

export const botConnections = pgTable(
  "bot_connections",
  {
    botId: uuid("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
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

export type Connection = typeof connections.$inferSelect;
export type NewConnection = typeof connections.$inferInsert;
export type BotConnection = typeof botConnections.$inferSelect;
export type NewBotConnection = typeof botConnections.$inferInsert;
