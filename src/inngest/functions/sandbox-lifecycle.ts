import { and, asc, eq, gt, inArray, isNull, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { sandboxSessions, sandboxToolRuns } from "@/db/schema";
import { inngest } from "@/inngest/client";
import { getSandboxProvider, isSandboxProviderAvailable } from "@/lib/sandbox";
import {
  getSandboxLifecycleAction,
  normalizeSandboxError,
  SANDBOX_IDLE_PAUSE_MS,
} from "@/lib/sandbox/core";

const SESSION_BATCH_SIZE = 100;

export const sandboxLifecycleReaper = inngest.createFunction(
  {
    id: "sandbox-lifecycle-reaper",
    triggers: [{ cron: "* * * * *" }],
    retries: 3,
    concurrency: 1,
  },
  async ({ step }) => {
    const candidates = await step.run(
      "load-sandbox-lifecycle-candidates",
      async () => {
        const now = new Date();
        const idleCutoff = new Date(now.getTime() - SANDBOX_IDLE_PAUSE_MS);
        const [expired, idle] = await Promise.all([
          db
            .select({
              id: sandboxSessions.id,
              chatId: sandboxSessions.chatId,
              provider: sandboxSessions.provider,
              providerSessionId: sandboxSessions.providerSessionId,
              state: sandboxSessions.state,
              lastUsedAt: sandboxSessions.lastUsedAt,
              expiresAt: sandboxSessions.expiresAt,
            })
            .from(sandboxSessions)
            .where(
              and(
                inArray(sandboxSessions.state, ["running", "paused"]),
                lte(sandboxSessions.expiresAt, now),
              ),
            )
            .orderBy(asc(sandboxSessions.expiresAt))
            .limit(SESSION_BATCH_SIZE),
          db
            .select({
              id: sandboxSessions.id,
              chatId: sandboxSessions.chatId,
              provider: sandboxSessions.provider,
              providerSessionId: sandboxSessions.providerSessionId,
              state: sandboxSessions.state,
              lastUsedAt: sandboxSessions.lastUsedAt,
              expiresAt: sandboxSessions.expiresAt,
            })
            .from(sandboxSessions)
            .where(
              and(
                eq(sandboxSessions.state, "running"),
                lte(sandboxSessions.lastUsedAt, idleCutoff),
                or(
                  isNull(sandboxSessions.expiresAt),
                  gt(sandboxSessions.expiresAt, now),
                ),
              ),
            )
            .orderBy(asc(sandboxSessions.lastUsedAt))
            .limit(SESSION_BATCH_SIZE),
        ]);

        return [
          ...new Map(
            [...expired, ...idle].map((row) => [row.id, row]),
          ).values(),
        ];
      },
    );

    let paused = 0;
    let expired = 0;
    let skipped = 0;

    for (const candidate of candidates) {
      const result = await step.run(
        `reap-sandbox-session-${candidate.id}`,
        async () => {
          const [current] = await db
            .select({
              id: sandboxSessions.id,
              chatId: sandboxSessions.chatId,
              provider: sandboxSessions.provider,
              providerSessionId: sandboxSessions.providerSessionId,
              state: sandboxSessions.state,
              lastUsedAt: sandboxSessions.lastUsedAt,
              expiresAt: sandboxSessions.expiresAt,
            })
            .from(sandboxSessions)
            .where(eq(sandboxSessions.id, candidate.id))
            .limit(1);

          if (!current || !["running", "paused"].includes(current.state)) {
            return "skipped" as const;
          }

          const [activeRun] = await db
            .select({ id: sandboxToolRuns.id })
            .from(sandboxToolRuns)
            .where(
              and(
                eq(sandboxToolRuns.chatId, current.chatId),
                inArray(sandboxToolRuns.state, ["pending", "running"]),
              ),
            )
            .limit(1);
          if (activeRun) return "skipped" as const;

          if (!isSandboxProviderAvailable(current.provider)) {
            return "skipped" as const;
          }

          const sandboxProvider = getSandboxProvider(current.provider);
          const action = getSandboxLifecycleAction(current, new Date());
          if (action === "keep") return "skipped" as const;

          if (action === "destroy") {
            try {
              await sandboxProvider.destroySession(current.providerSessionId);
            } catch (error) {
              if (normalizeSandboxError(error).code !== "not_found")
                throw error;
            }
            await db
              .update(sandboxSessions)
              .set({ state: "expired" })
              .where(eq(sandboxSessions.id, current.id));
            return "expired" as const;
          }

          try {
            const pausedSession = await sandboxProvider.pauseSession(
              current.providerSessionId,
            );
            await db
              .update(sandboxSessions)
              .set({
                state: pausedSession.state,
                expiresAt: pausedSession.expiresAt,
              })
              .where(eq(sandboxSessions.id, current.id));
            return "paused" as const;
          } catch (error) {
            if (normalizeSandboxError(error).code !== "not_found") throw error;
            await db
              .update(sandboxSessions)
              .set({ state: "expired" })
              .where(eq(sandboxSessions.id, current.id));
            return "expired" as const;
          }
        },
      );

      if (result === "paused") paused += 1;
      else if (result === "expired") expired += 1;
      else skipped += 1;
    }

    return { inspected: candidates.length, paused, expired, skipped };
  },
);
