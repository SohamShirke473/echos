import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-orm/zod";
import { nanoid } from "nanoid";
import type * as z from "zod";

export const bots = pgTable(
  "bots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    avatar: text("avatar").notNull(),
    memory: text("memory").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("bots_user_id_idx").on(table.userId)],
);

export const insertBotSchema = createInsertSchema(bots, {
  userId: (schema) => schema.min(1),
  name: (schema) => schema.trim().min(1),
  avatar: (schema) => schema.trim().min(1),
});

export const selectBotSchema = createSelectSchema(bots);

export const createBotInputSchema = insertBotSchema.omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
});

export const updateBotSchema = createUpdateSchema(bots, {
  name: (schema) => schema.trim().min(1),
  avatar: (schema) => schema.trim().min(1),
}).omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
});

export type Bot = z.infer<typeof selectBotSchema>;
export type InsertBot = z.infer<typeof insertBotSchema>;
export type CreateBotInput = z.infer<typeof createBotInputSchema>;
export type UpdateBotInput = z.infer<typeof updateBotSchema>;
