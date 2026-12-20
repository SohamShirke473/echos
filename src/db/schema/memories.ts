import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import { bots } from "./bots";
import { channels } from "./channels";
import { messages } from "./messages";

export const memoryCategoryValues = [
  "fact",
  "preference",
  "goal",
  "instruction",
  "context",
  "decision",
] as const;

export type MemoryCategory = (typeof memoryCategoryValues)[number];

export const memoryCategoryEnum = pgEnum(
  "memory_category",
  memoryCategoryValues,
);

export const memories = pgTable(
  "memories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    botId: uuid("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    sourceChannelId: uuid("source_channel_id").references(() => channels.id, {
      onDelete: "set null",
    }),
    sourceMessageId: text("source_message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    content: text("content").notNull(),
    category: memoryCategoryEnum("category").notNull().default("fact"),
    embedding: vector("embedding", { dimensions: 768 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("memories_owner_id_idx").on(table.ownerId),
    index("memories_owner_bot_idx").on(table.ownerId, table.botId),
    index("memories_embedding_hnsw_idx").using(
      "hnsw",
      table.embedding.op("vector_cosine_ops"),
    ),
  ],
);

export type Memory = typeof memories.$inferSelect;
export type NewMemory = typeof memories.$inferInsert;
