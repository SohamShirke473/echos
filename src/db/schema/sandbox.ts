import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-orm/zod";
import { nanoid } from "nanoid";
import type * as z from "zod";
import { chats } from "./chats";

export const sandboxSessionState = pgEnum("sandbox_session_state", [
  "running",
  "paused",
  "destroyed",
  "expired",
]);

export const artifactKind = pgEnum("artifact_kind", [
  "document",
  "screenshot",
  "other",
  "internal_screen",
]);

export type ArtifactKind = (typeof artifactKind.enumValues)[number];

export const sandboxToolRunState = pgEnum("sandbox_tool_run_state", [
  "pending",
  "running",
  "completed",
  "failed",
  "uncertain",
]);

export const sandboxSessions = pgTable(
  "sandbox_sessions",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    provider: text("provider").notNull(),
    providerSessionId: text("provider_session_id").notNull(),
    state: sandboxSessionState("state").notNull().default("running"),
    desktopEnabled: boolean("desktop_enabled").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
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
    uniqueIndex("sandbox_sessions_chat_id_idx").on(table.chatId),
    uniqueIndex("sandbox_sessions_provider_session_id_idx").on(
      table.provider,
      table.providerSessionId,
    ),
    index("sandbox_sessions_user_id_idx").on(table.userId),
    index("sandbox_sessions_state_expires_at_idx").on(
      table.state,
      table.expiresAt,
    ),
  ],
);

export const artifacts = pgTable(
  "artifacts",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    messageId: text("message_id"),
    objectKey: text("object_key").notNull().unique(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    checksum: text("checksum").notNull(),
    kind: artifactKind("kind").notNull().default("other"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("artifacts_user_chat_created_at_idx").on(
      table.userId,
      table.chatId,
      table.createdAt,
    ),
    index("artifacts_message_id_idx").on(table.messageId),
  ],
);

export const sandboxToolRuns = pgTable(
  "sandbox_tool_runs",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    chatId: text("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    assistantMessageId: text("assistant_message_id").notNull(),
    toolCallId: text("tool_call_id").notNull(),
    operation: text("operation").notNull(),
    state: sandboxToolRunState("state").notNull().default("pending"),
    inputFingerprint: text("input_fingerprint").notNull(),
    result: jsonb("result").$type<Record<string, unknown>>(),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("sandbox_tool_runs_message_call_idx").on(
      table.assistantMessageId,
      table.toolCallId,
    ),
    index("sandbox_tool_runs_chat_created_at_idx").on(
      table.chatId,
      table.createdAt,
    ),
    index("sandbox_tool_runs_state_idx").on(table.state),
  ],
);

export const insertSandboxSessionSchema = createInsertSchema(sandboxSessions);
export const selectSandboxSessionSchema = createSelectSchema(sandboxSessions);
export const insertArtifactSchema = createInsertSchema(artifacts, {
  filename: (schema) => schema.min(1),
  contentType: (schema) => schema.min(1),
  size: (schema) => schema.int().nonnegative(),
  checksum: (schema) => schema.min(1),
});
export const selectArtifactSchema = createSelectSchema(artifacts);
export const insertSandboxToolRunSchema = createInsertSchema(sandboxToolRuns);
export const selectSandboxToolRunSchema = createSelectSchema(sandboxToolRuns);

export type SandboxSessionRecord = z.infer<typeof selectSandboxSessionSchema>;
export type InsertSandboxSession = z.infer<typeof insertSandboxSessionSchema>;
export type Artifact = z.infer<typeof selectArtifactSchema>;
export type InsertArtifact = z.infer<typeof insertArtifactSchema>;
export type SandboxToolRun = z.infer<typeof selectSandboxToolRunSchema>;
export type InsertSandboxToolRun = z.infer<typeof insertSandboxToolRunSchema>;
