import { auth } from "@clerk/nextjs/server";
import { start } from "workflow/api";
import * as z from "zod";
import {
  assertSafeBrowserUrl,
  isBrowserEnabled,
  signBrowserResourceToken,
} from "@/modules/browser";
import { browserAgentWorkflow } from "@/workflows/browser-agent/workflow";

const createBrowserRunSchema = z.object({
  task: z.string().min(5).max(1000),
  startUrl: z.url().optional(),
  maxSteps: z.number().int().min(2).max(16).optional(),
});

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isBrowserEnabled()) {
    return Response.json(
      {
        error:
          "Cloudflare Browser Run is not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.",
      },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createBrowserRunSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid browser run request", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  if (parsed.data.startUrl) {
    try {
      assertSafeBrowserUrl(parsed.data.startUrl);
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Invalid startUrl" },
        { status: 400 },
      );
    }
  }

  const run = await start(browserAgentWorkflow, [parsed.data]);
  const runToken = signBrowserResourceToken("run", userId, run.runId);

  return Response.json(
    {
      runId: run.runId,
      runToken,
    },
    { status: 202 },
  );
}
