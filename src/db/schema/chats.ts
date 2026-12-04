import { defineRelations } from "drizzle-orm";
import {
  index,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-orm/zod";
import { nanoid } from "nanoid";
import type * as z from "zod";
import { bots } from "./bots";

export const chatKind = pgEnum("chat_kind", ["direct", "group"]);

export const chats = pgTable(
  "chats",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    kind: chatKind("kind").notNull().default("direct"),
    name: text("name"),
    lastMessagePreview: text("last_message_preview"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("chats_user_id_idx").on(table.userId)],
);

export const chatMembers = pgTable(
  "chat_members",
  {
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.chatId, table.botId] }),
    index("chat_members_bot_id_idx").on(table.botId),
  ],
);

export const chatRelations = defineRelations(
  { bots, chats, chatMembers },
  ({
    bots: botTable,
    chats: chatTable,
    chatMembers: chatMemberTable,
    many,
    one,
  }) => ({
    bots: {
      memberships: many.chatMembers({
        from: botTable.id,
        to: chatMemberTable.botId,
      }),
    },
    chats: {
      members: many.chatMembers({
        from: chatTable.id,
        to: chatMemberTable.chatId,
      }),
    },
    chatMembers: {
      chat: one.chats({ from: chatMemberTable.chatId, to: chatTable.id }),
      bot: one.bots({ from: chatMemberTable.botId, to: botTable.id }),
    },
  }),
);

export const insertChatSchema = createInsertSchema(chats, {
  userId: (schema) => schema.min(1),
  name: (schema) => schema.trim().min(1),
});

export const selectChatSchema = createSelectSchema(chats);
export const insertChatMemberSchema = createInsertSchema(chatMembers);
export const selectChatMemberSchema = createSelectSchema(chatMembers);

export type Chat = z.infer<typeof selectChatSchema>;
export type InsertChat = z.infer<typeof insertChatSchema>;
export type ChatMember = z.infer<typeof selectChatMemberSchema>;
export type InsertChatMember = z.infer<typeof insertChatMemberSchema>;
