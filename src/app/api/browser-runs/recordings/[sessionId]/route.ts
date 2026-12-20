import { auth } from "@clerk/nextjs/server";
import {
  CloudflareHttpError,
  fetchCloudflareSessionRecording,
  isBrowserEnabled,
  verifyBrowserResourceToken,
} from "@/modules/browser";

const SESSION_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export async function GET(
  req: Request,
  context: { params: Promise<{ sessionId: string }> },
) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isBrowserEnabled()) {
    return Response.json(
      { error: "Cloudflare Browser Run is not configured." },
      { status: 503 },
    );
  }

  const { sessionId } = await context.params;
  if (!sessionId || !SESSION_ID_PATTERN.test(sessionId)) {
    return Response.json({ error: "Invalid sessionId" }, { status: 400 });
  }

  const url = new URL(req.url);
  const token =
    url.searchParams.get("token") ??
    req.headers.get("x-browser-recording-token");
  if (!verifyBrowserResourceToken("recording", userId, sessionId, token)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const recording = await fetchCloudflareSessionRecording(sessionId);
    if (recording.status === "processing") {
      return Response.json(recording, { status: 202 });
    }
    return Response.json(recording, { status: 200 });
  } catch (error) {
    console.error("Failed to fetch Cloudflare browser recording:", error);
    const status = error instanceof CloudflareHttpError ? error.status : 500;
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load browser session recording.",
      },
      { status: status >= 400 && status < 600 ? status : 500 },
    );
  }
}
