import {
  createModelCallToUIChunkTransform,
  type ModelCallStreamPart,
} from "@ai-sdk/workflow";
import { auth } from "@clerk/nextjs/server";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { verifyBrowserResourceToken } from "@/modules/browser";

export async function GET(
  req: Request,
  context: { params: Promise<{ runId: string }> },
) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { runId } = await context.params;
  if (!runId) {
    return Response.json({ error: "Missing runId" }, { status: 400 });
  }

  const url = new URL(req.url);
  const token =
    url.searchParams.get("token") ?? req.headers.get("x-browser-run-token");
  if (!verifyBrowserResourceToken("run", userId, runId, token)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const run = getRun(runId);
  const wantsStream = url.searchParams.get("stream") === "1";

  if (wantsStream) {
    const startIndexParam = url.searchParams.get("startIndex");
    const startIndex = startIndexParam ? Number(startIndexParam) : undefined;
    const readable = run.getReadable<ModelCallStreamPart>(
      Number.isFinite(startIndex) ? { startIndex } : undefined,
    );

    return createUIMessageStreamResponse({
      stream: readable.pipeThrough(createModelCallToUIChunkTransform()),
    });
  }

  const status = await run.status;
  if (status === "completed") {
    const result = await run.returnValue;
    return Response.json({ runId, status, result });
  }

  return Response.json({ runId, status });
}
