import "server-only";

import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { sandboxSessions, sandboxToolRuns } from "@/db/schema";
import { env } from "@/lib/env";
import { type SandboxOperation, stableJsonStringify } from "./core";

export async function getSandboxSessionForChat({
  chatId,
  userId,
}: {
  chatId: string;
  userId: string;
}) {
  const [session] = await db
    .select()
    .from(sandboxSessions)
    .where(
      and(
        eq(sandboxSessions.chatId, chatId),
        eq(sandboxSessions.userId, userId),
      ),
    )
    .limit(1);

  return session ?? null;
}

export async function saveSandboxSession({
  chatId,
  userId,
  provider,
  providerSessionId,
  state,
  desktopEnabled,
  expiresAt,
}: {
  chatId: string;
  userId: string;
  provider: string;
  providerSessionId: string;
  state: "running" | "paused" | "destroyed" | "expired";
  desktopEnabled: boolean;
  expiresAt: Date | null;
}) {
  const [session] = await db
    .insert(sandboxSessions)
    .values({
      chatId,
      userId,
      provider,
      providerSessionId,
      state,
      desktopEnabled,
      expiresAt,
      lastUsedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: sandboxSessions.chatId,
      set: {
        provider,
        providerSessionId,
        state,
        desktopEnabled,
        expiresAt,
        lastUsedAt: new Date(),
      },
    })
    .returning();

  if (!session) throw new Error("Sandbox session was not persisted");
  return session;
}

export async function touchSandboxSession(id: string): Promise<void> {
  await db
    .update(sandboxSessions)
    .set({ lastUsedAt: new Date() })
    .where(eq(sandboxSessions.id, id));
}

export function fingerprintSandboxInput(
  operation: SandboxOperation,
  input: unknown,
): string {
  return createHmac("sha256", env.CLERK_SECRET_KEY)
    .update(operation)
    .update("\0")
    .update(stableJsonStringify(input))
    .digest("hex");
}

export async function findSandboxToolRun({
  assistantMessageId,
  toolCallId,
}: {
  assistantMessageId: string;
  toolCallId: string;
}) {
  const [run] = await db
    .select()
    .from(sandboxToolRuns)
    .where(
      and(
        eq(sandboxToolRuns.assistantMessageId, assistantMessageId),
        eq(sandboxToolRuns.toolCallId, toolCallId),
      ),
    )
    .limit(1);

  return run ?? null;
}
