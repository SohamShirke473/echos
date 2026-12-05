import { and, eq, inArray } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { db } from "@/db";
import { bots, chatMembers, chats, sandboxToolRuns } from "@/db/schema";
import { inngest } from "@/inngest/client";
import { chatCancelRequested, sandboxToolRequested } from "@/inngest/events";
import { env } from "@/lib/env";
import { getSandboxProvider, isSandboxProviderAvailable } from "@/lib/sandbox";
import {
  normalizeSandboxError,
  SANDBOX_IDLE_TIMEOUT_MS,
  SandboxError,
  type SandboxOperation,
  sandboxOperationInputs,
} from "@/lib/sandbox/core";
import { executeSandboxOperation } from "@/lib/sandbox/execute";
import {
  findSandboxToolRun,
  fingerprintSandboxInput,
  getSandboxSessionForChat,
  saveSandboxSession,
} from "@/lib/sandbox/persistence";

const SESSION_TIMEOUT_MS = SANDBOX_IDLE_TIMEOUT_MS;

type SandboxToolEvent = {
  chatId: string;
  userId: string;
  botId: string;
  assistantMessageId: string;
  toolCallId: string;
  operation: SandboxOperation;
  input: Record<string, unknown>;
};

async function ensureOwnedChat(
  chatId: string,
  userId: string,
  botId: string,
): Promise<void> {
  const [chat] = await db
    .select({
      id: chats.id,
      sandboxToolsEnabled: bots.sandboxToolsEnabled,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(
      bots,
      and(
        eq(bots.id, chatMembers.botId),
        eq(bots.id, botId),
        eq(bots.userId, userId),
      ),
    )
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.userId, userId),
        eq(chats.kind, "direct"),
      ),
    )
    .limit(1);

  if (!chat) throw new NonRetriableError("Chat not found");
  if (!chat.sandboxToolsEnabled) {
    throw new NonRetriableError("Sandbox tools are disabled for this bot");
  }
}

async function executeOperation(
  event: SandboxToolEvent,
  input: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (env.SANDBOX_ENABLED !== "true") {
    throw new NonRetriableError("Sandbox tools are disabled");
  }

  await ensureOwnedChat(event.chatId, event.userId, event.botId);

  if (event.operation === "prepare") {
    const existing = await getSandboxSessionForChat({
      chatId: event.chatId,
      userId: event.userId,
    });
    if (
      existing &&
      existing.state !== "destroyed" &&
      existing.state !== "expired"
    ) {
      if (input.desktop === true && !existing.desktopEnabled) {
        throw new SandboxError(
          "unsupported_operation",
          "This chat workspace was prepared without desktop support. Start a new chat and request desktop access before workspace work.",
        );
      }
    }

    const reusableSession =
      existing && existing.state !== "destroyed" && existing.state !== "expired"
        ? existing
        : null;
    const providerId = reusableSession?.provider ?? env.SANDBOX_PROVIDER;
    const sandboxProvider = getSandboxProvider(providerId);
    const session = await sandboxProvider.createOrResumeSession({
      chatId: event.chatId,
      sessionId: reusableSession?.providerSessionId,
      desktop: input.desktop === true,
      timeoutMs: SESSION_TIMEOUT_MS,
    });
    const record = await saveSandboxSession({
      chatId: event.chatId,
      userId: event.userId,
      provider: providerId,
      providerSessionId: session.id,
      state: session.state,
      desktopEnabled: session.capabilities.desktop,
      expiresAt: session.expiresAt,
    });

    return {
      success: true,
      state: session.state,
      desktop: session.capabilities.desktop,
      expiresAt: session.expiresAt?.toISOString() ?? null,
      sessionReady: Boolean(record.id),
    };
  }

  let session = await getSandboxSessionForChat({
    chatId: event.chatId,
    userId: event.userId,
  });
  if (
    !session ||
    session.state === "destroyed" ||
    session.state === "expired"
  ) {
    throw new SandboxError(
      "not_found",
      "No active sandbox workspace exists. Call sandbox_prepare first.",
    );
  }
  const sandboxProvider = getSandboxProvider(session.provider);
  const resumed = await sandboxProvider.createOrResumeSession({
    chatId: event.chatId,
    sessionId: session.providerSessionId,
    desktop: session.desktopEnabled,
    timeoutMs: SESSION_TIMEOUT_MS,
  });
  session = await saveSandboxSession({
    chatId: event.chatId,
    userId: event.userId,
    provider: session.provider,
    providerSessionId: resumed.id,
    state: resumed.state,
    desktopEnabled: resumed.capabilities.desktop,
    expiresAt: resumed.expiresAt,
  });
  return executeSandboxOperation(event.operation, input, {
    provider: sandboxProvider,
    sessionId: session.providerSessionId,
    chatId: event.chatId,
    userId: event.userId,
    assistantMessageId: event.assistantMessageId,
  });
}

export const sandboxToolWorker = inngest.createFunction(
  {
    id: "sandbox-tool-worker",
    triggers: [sandboxToolRequested],
    retries: 3,
    timeouts: { finish: "2m" },
    concurrency: { key: "event.data.chatId", limit: 1 },
    cancelOn: [
      {
        event: "chat/cancel.requested",
        if: "async.data.chatId == event.data.chatId && async.data.userId == event.data.userId",
      },
    ],
  },
  async ({ event, step }) => {
    const request = event.data as SandboxToolEvent;
    await step.run("authorize-sandbox-chat", () =>
      ensureOwnedChat(request.chatId, request.userId, request.botId),
    );

    const parsedInput = sandboxOperationInputs[request.operation].safeParse(
      request.input,
    );
    if (!parsedInput.success) {
      throw new NonRetriableError("Invalid sandbox tool input");
    }
    const input = parsedInput.data as Record<string, unknown>;
    const inputFingerprint = fingerprintSandboxInput(request.operation, input);

    const claimed = await step.run("claim-sandbox-tool-run", async () => {
      await db
        .insert(sandboxToolRuns)
        .values({
          chatId: request.chatId,
          userId: request.userId,
          assistantMessageId: request.assistantMessageId,
          toolCallId: request.toolCallId,
          operation: request.operation,
          state: "pending",
          inputFingerprint,
        })
        .onConflictDoNothing();

      const run = await findSandboxToolRun(request);
      if (!run) throw new Error("Sandbox tool run claim was not persisted");
      if (
        run.userId !== request.userId ||
        run.chatId !== request.chatId ||
        run.operation !== request.operation ||
        run.inputFingerprint !== inputFingerprint
      ) {
        throw new NonRetriableError(
          "Sandbox tool-call identity was reused with different input",
        );
      }
      return {
        id: run.id,
        state: run.state,
        result: run.result,
        error: run.error,
      };
    });

    if (claimed.state === "completed" && claimed.result) {
      return claimed.result;
    }
    if (claimed.state === "failed" || claimed.state === "uncertain") {
      return {
        success: false,
        outcome: claimed.state,
        error: claimed.error ?? "This tool call cannot be safely repeated.",
      };
    }

    return step.run("execute-sandbox-tool", async () => {
      const current = await findSandboxToolRun(request);
      if (!current) throw new Error("Sandbox tool run disappeared");

      if (current.state === "completed" && current.result)
        return current.result;
      if (current.state === "failed" || current.state === "uncertain") {
        return {
          success: false,
          outcome: current.state,
          error: current.error ?? "This tool call cannot be safely repeated.",
        };
      }
      if (current.state !== "pending") {
        const error =
          "The operation may have started before execution was interrupted; it was not replayed.";
        await db
          .update(sandboxToolRuns)
          .set({ state: "uncertain", error, completedAt: new Date() })
          .where(eq(sandboxToolRuns.id, current.id));
        return { success: false, outcome: "uncertain", error };
      }

      await db
        .update(sandboxToolRuns)
        .set({ state: "running", startedAt: new Date() })
        .where(eq(sandboxToolRuns.id, current.id));

      try {
        const result = await executeOperation(request, input);
        await db
          .update(sandboxToolRuns)
          .set({
            state: "completed",
            result,
            error: null,
            completedAt: new Date(),
          })
          .where(eq(sandboxToolRuns.id, current.id));
        return result;
      } catch (error) {
        const normalized = normalizeSandboxError(error);
        const uncertain =
          normalized.code === "timeout" ||
          normalized.code === "provider_unavailable" ||
          normalized.code === "unknown";
        const state = uncertain ? "uncertain" : "failed";
        const safeError = normalized.message.slice(0, 1_000);
        const result = {
          success: false,
          outcome: state,
          error: safeError,
        };
        await db
          .update(sandboxToolRuns)
          .set({
            state,
            error: safeError,
            result,
            completedAt: new Date(),
          })
          .where(eq(sandboxToolRuns.id, current.id));
        return result;
      }
    });
  },
);

export const sandboxToolCancellationCleanup = inngest.createFunction(
  {
    id: "sandbox-tool-cancellation-cleanup",
    triggers: [chatCancelRequested],
    retries: 3,
  },
  async ({ event, step }) => {
    const marked = await step.run(
      "mark-cancelled-sandbox-tool-runs-uncertain",
      async () => {
        const rows = await db
          .update(sandboxToolRuns)
          .set({
            state: "uncertain",
            error:
              "The chat was cancelled while this operation was pending or running; its outcome may be uncertain.",
            completedAt: new Date(),
          })
          .where(
            and(
              eq(sandboxToolRuns.chatId, event.data.chatId),
              eq(sandboxToolRuns.userId, event.data.userId),
              inArray(sandboxToolRuns.state, ["pending", "running"]),
            ),
          )
          .returning({ id: sandboxToolRuns.id });

        return { markedUncertain: rows.length };
      },
    );

    const sessionCleanup = await step.run(
      "pause-cancelled-chat-sandbox",
      async () => {
        const session = await getSandboxSessionForChat({
          chatId: event.data.chatId,
          userId: event.data.userId,
        });
        if (!session || session.state !== "running") {
          return "skipped" as const;
        }
        if (!isSandboxProviderAvailable(session.provider)) {
          return "skipped" as const;
        }

        const sandboxProvider = getSandboxProvider(session.provider);
        try {
          const paused = await sandboxProvider.pauseSession(
            session.providerSessionId,
          );
          await saveSandboxSession({
            chatId: event.data.chatId,
            userId: event.data.userId,
            provider: session.provider,
            providerSessionId: paused.id,
            state: paused.state,
            desktopEnabled: paused.capabilities.desktop,
            expiresAt: paused.expiresAt,
          });
          return "paused" as const;
        } catch (error) {
          if (normalizeSandboxError(error).code !== "not_found") throw error;
          await saveSandboxSession({
            chatId: event.data.chatId,
            userId: event.data.userId,
            provider: session.provider,
            providerSessionId: session.providerSessionId,
            state: "expired",
            desktopEnabled: session.desktopEnabled,
            expiresAt: session.expiresAt,
          });
          return "expired" as const;
        }
      },
    );

    return { ...marked, sessionCleanup };
  },
);
