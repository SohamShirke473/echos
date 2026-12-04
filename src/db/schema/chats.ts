import { defineRelations } from "drizzle-orm";
import {
  index,
  jsonb,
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
export const messageRole = pgEnum("message_role", ["user", "assistant"]);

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

export const messages = pgTable(
  "messages",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    botId: text("bot_id")
      .notNull()
      .references(() => bots.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    role: messageRole("role").notNull(),
    parts: jsonb("parts").$type<Array<Record<string, unknown>>>().notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("messages_chat_id_idx").on(table.chatId),
    index("messages_bot_id_idx").on(table.botId),
    index("messages_user_id_idx").on(table.userId),
  ],
);

export const chatRelations = defineRelations(
  { bots, chats, chatMembers, messages },
  ({
    bots: botTable,
    chats: chatTable,
    chatMembers: chatMemberTable,
    messages: messageTable,
    many,
    one,
  }) => ({
    bots: {
      memberships: many.chatMembers({
        from: botTable.id,
        to: chatMemberTable.botId,
      }),
      messages: many.messages({ from: botTable.id, to: messageTable.botId }),
    },
    chats: {
      members: many.chatMembers({
        from: chatTable.id,
        to: chatMemberTable.chatId,
      }),
      messages: many.messages({ from: chatTable.id, to: messageTable.chatId }),
    },
    chatMembers: {
      chat: one.chats({ from: chatMemberTable.chatId, to: chatTable.id }),
      bot: one.bots({ from: chatMemberTable.botId, to: botTable.id }),
    },
    messages: {
      chat: one.chats({ from: messageTable.chatId, to: chatTable.id }),
      bot: one.bots({ from: messageTable.botId, to: botTable.id }),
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
export const insertMessageSchema = createInsertSchema(messages);
export const selectMessageSchema = createSelectSchema(messages);

export type Chat = z.infer<typeof selectChatSchema>;
export type InsertChat = z.infer<typeof insertChatSchema>;
export type ChatMember = z.infer<typeof selectChatMemberSchema>;
export type InsertChatMember = z.infer<typeof insertChatMemberSchema>;
export type Message = z.infer<typeof selectMessageSchema>;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
