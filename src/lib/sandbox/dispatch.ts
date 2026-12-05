import "server-only";

import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { sandboxToolRuns } from "@/db/schema";
import { inngest } from "@/inngest/client";
import { sandboxToolRequested } from "@/inngest/events";
import { type SandboxOperation, sandboxOperationInputs } from "./core";
import { findSandboxToolRun, fingerprintSandboxInput } from "./persistence";

const TOOL_RESULT_WAIT_MS = 90_000;
const POLL_INTERVAL_MS = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function dispatchSandboxTool({
  chatId,
  userId,
  botId,
  assistantMessageId,
  toolCallId,
  operation,
  input,
}: {
  chatId: string;
  userId: string;
  botId: string;
  assistantMessageId: string;
  toolCallId: string;
  operation: SandboxOperation;
  input: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const parsedInput = sandboxOperationInputs[operation].safeParse(input);
  if (!parsedInput.success) {
    return {
      success: false,
      outcome: "failed",
      error: "Invalid sandbox tool input",
    };
  }
  const normalizedInput = parsedInput.data as Record<string, unknown>;
  const inputFingerprint = fingerprintSandboxInput(operation, normalizedInput);

  await db
    .insert(sandboxToolRuns)
    .values({
      chatId,
      userId,
      assistantMessageId,
      toolCallId,
      operation,
      state: "pending",
      inputFingerprint,
    })
    .onConflictDoNothing();

  const existing = await findSandboxToolRun({ assistantMessageId, toolCallId });
  if (
    !existing ||
    existing.chatId !== chatId ||
    existing.userId !== userId ||
    existing.operation !== operation ||
    existing.inputFingerprint !== inputFingerprint
  ) {
    return {
      success: false,
      outcome: "failed",
      error: "Sandbox tool-call identity was reused with different input",
    };
  }
  if (existing.state === "completed" && existing.result) return existing.result;
  if (existing.state === "failed" || existing.state === "uncertain") {
    return {
      success: false,
      outcome: existing.state,
      error: existing.error ?? "This tool call cannot be safely repeated.",
    };
  }

  const eventId = createHash("sha256")
    .update("sandbox-tool:v1:")
    .update(assistantMessageId)
    .update(":")
    .update(toolCallId)
    .digest("hex");

  await inngest.send(
    sandboxToolRequested.create(
      {
        chatId,
        userId,
        botId,
        assistantMessageId,
        toolCallId,
        operation,
        input: normalizedInput,
      },
      { id: eventId },
    ),
  );

  const deadline = Date.now() + TOOL_RESULT_WAIT_MS;
  while (Date.now() < deadline) {
    const run = await findSandboxToolRun({ assistantMessageId, toolCallId });
    if (run && (run.userId !== userId || run.chatId !== chatId)) {
      return {
        success: false,
        outcome: "failed",
        error: "Tool run ownership mismatch",
      };
    }
    if (run?.state === "completed" && run.result) return run.result;
    if (run?.state === "failed" || run?.state === "uncertain") {
      return {
        success: false,
        outcome: run.state,
        error: run.error ?? "The sandbox operation did not complete safely.",
      };
    }
    await sleep(POLL_INTERVAL_MS);
  }

  await db
    .update(sandboxToolRuns)
    .set({
      state: "uncertain",
      error:
        "The sandbox worker did not return a result in time; do not repeat this operation automatically.",
      completedAt: new Date(),
    })
    .where(
      and(
        eq(sandboxToolRuns.assistantMessageId, assistantMessageId),
        eq(sandboxToolRuns.toolCallId, toolCallId),
        inArray(sandboxToolRuns.state, ["pending", "running"]),
      ),
    );

  return {
    success: false,
    outcome: "uncertain",
    error:
      "The sandbox worker did not return a result in time. The operation may have run; do not repeat it automatically.",
  };
}
