import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import {
  createInsertSchema,
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-orm/zod";
import { nanoid } from "nanoid";
import type * as z from "zod";
import { botFormSchema } from "@/features/bots/schema";
import type { MemoryRecord } from "@/features/memories/schema";

export const bots = pgTable(
  "bots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    job: text("job").notNull().default(""),
    avatar: integer("avatar").notNull(),
    instructions: text("instructions").notNull().default(""),
    sandboxToolsEnabled: boolean("sandbox_tools_enabled")
      .notNull()
      .default(false),
    memory: jsonb("memory")
      .$type<MemoryRecord[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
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
  job: (schema) => schema.trim().min(1),
  avatar: (schema) => schema.int().min(1).max(12),
  instructions: (schema) => schema.trim().max(2000),
});

export const selectBotSchema = createSelectSchema(bots);

export const createBotInputSchema = insertBotSchema
  .omit({
    id: true,
    userId: true,
    createdAt: true,
    updatedAt: true,
    memory: true,
  })
  .extend(botFormSchema.shape);

export const updateBotSchema = createUpdateSchema(bots, {
  name: (schema) => schema.trim().min(1),
  job: (schema) => schema.trim().min(1),
  avatar: (schema) => schema.int().min(1).max(12),
  instructions: (schema) => schema.trim().max(2000),
}).omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
  memory: true,
});

export type Bot = z.infer<typeof selectBotSchema>;
export type InsertBot = z.infer<typeof insertBotSchema>;
export type CreateBotInput = z.infer<typeof createBotInputSchema>;
export type UpdateBotInput = z.infer<typeof updateBotSchema>;
