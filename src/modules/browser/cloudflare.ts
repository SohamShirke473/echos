import {
  type AvailableModel,
  type Page,
  Stagehand,
} from "@browserbasehq/stagehand";
import { env } from "@/env";
import { assertSafeBrowserUrl } from "./security";
import type {
  BrowserScreenshot,
  CloudflareBrowserSession,
  CloudflareRecordingTarget,
  CloudflareSessionRecordingResult,
} from "./types";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";
const DEFAULT_KEEP_ALIVE_MS = 600_000; // 10 minutes
const MAX_MARKDOWN_CHARS = 12_000;

export function isBrowserEnabled(): boolean {
  return Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
}

function getCloudflareCredentials() {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) {
    throw new Error(
      "Cloudflare Browser Run is not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.",
    );
  }
  return { accountId, apiToken };
}

function resolveStagehandModelName(): AvailableModel {
  const configured = env.STAGEHAND_MODEL;
  if (
    configured.startsWith("google/") ||
    configured.startsWith("openai/") ||
    configured.startsWith("anthropic/") ||
    configured.startsWith("groq/") ||
    configured.startsWith("cerebras/")
  ) {
    return configured;
  }
  return `google/${configured}`;
}

export class CloudflareHttpError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(message: string, status: number, body: string) {
    super(message);
    this.name = "CloudflareHttpError";
    this.status = status;
    this.body = body;
  }
}

/**
 * Acquires a persistent Cloudflare Browser Run CDP session that stays alive
 * across durable Workflow steps until explicitly released via DELETE.
 */
export async function acquireCloudflareBrowserSession(
  keepAliveMs = DEFAULT_KEEP_ALIVE_MS,
): Promise<CloudflareBrowserSession> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const clampedKeepAlive = Math.max(60_000, Math.min(keepAliveMs, 600_000));

  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${accountId}/browser-run/devtools/browser?keep_alive=${clampedKeepAlive}&recording=true`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new CloudflareHttpError(
      `Failed to acquire Cloudflare browser session (${response.status}): ${body.slice(0, 300)}`,
      response.status,
      body,
    );
  }

  const data = (await response.json()) as {
    sessionId?: string;
    webSocketDebuggerUrl?: string;
    result?: {
      sessionId?: string;
      webSocketDebuggerUrl?: string;
    };
  };

  const sessionId = data.sessionId ?? data.result?.sessionId;
  const cdpUrl =
    data.webSocketDebuggerUrl ??
    data.result?.webSocketDebuggerUrl ??
    (sessionId
      ? `wss://api.cloudflare.com/client/v4/accounts/${accountId}/browser-run/devtools/browser/${sessionId}`
      : undefined);

  if (!sessionId || !cdpUrl) {
    throw new Error(
      `Unexpected Cloudflare Browser Run response: missing sessionId or webSocketDebuggerUrl.`,
    );
  }

  return {
    provider: "cloudflare",
    sessionId,
    cdpUrl,
    keepAliveMs: clampedKeepAlive,
  };
}

/**
 * Explicitly terminates a Cloudflare Browser Run session so billing &
 * concurrency slots are freed immediately.
 */
export async function releaseCloudflareBrowserSession(
  sessionId: string,
): Promise<void> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${accountId}/browser-run/devtools/browser/${sessionId}`;

  const response = await fetch(endpoint, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
  });

  // 404 means the session already expired or was closed.
  if (!response.ok && response.status !== 404) {
    const body = await response.text().catch(() => "");
    throw new CloudflareHttpError(
      `Failed to release Cloudflare browser session ${sessionId} (${response.status}): ${body.slice(0, 300)}`,
      response.status,
      body,
    );
  }
}

export interface AttachedStagehandContext {
  stagehand: Stagehand;
  page: Page;
}

/**
 * Re-attaches Stagehand v3 to an existing Cloudflare Browser Run session over
 * pure CDP (no Chrome extension required) for a single durable step, then
 * disconnects cleanly without closing the remote browser.
 */
export async function withCloudflareStagehand<T>(
  session: CloudflareBrowserSession,
  fn: (ctx: AttachedStagehandContext) => Promise<T>,
): Promise<T> {
  const { apiToken } = getCloudflareCredentials();

  const stagehand = new Stagehand({
    env: "LOCAL",
    keepAlive: true,
    disablePino: true,
    verbose: 0,
    model: {
      modelName: resolveStagehandModelName(),
      apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY,
    },
    localBrowserLaunchOptions: {
      cdpUrl: session.cdpUrl,
      cdpHeaders: {
        Authorization: `Bearer ${apiToken}`,
      },
    },
  });

  try {
    await stagehand.init();

    const pages = stagehand.context.pages();
    const page =
      stagehand.context.activePage() ??
      pages[0] ??
      (await stagehand.context.newPage());

    return await fn({ stagehand, page });
  } finally {
    await stagehand.close().catch(() => {});
  }
}

/**
 * Fast stateless Cloudflare Browser Run REST call to render a JS page and
 * return clean Markdown without provisioning a stateful CDP session.
 */
export async function fetchCloudflareMarkdown(
  rawUrl: string,
  maxCharacters = MAX_MARKDOWN_CHARS,
  options?: { signal?: AbortSignal },
): Promise<{ url: string; markdown: string; truncated: boolean }> {
  const safeUrl = assertSafeBrowserUrl(rawUrl).toString();
  const { accountId, apiToken } = getCloudflareCredentials();

  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${accountId}/browser-run/markdown`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url: safeUrl,
      gotoOptions: {
        waitUntil: "networkidle2",
      },
    }),
    signal: options?.signal,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new CloudflareHttpError(
      `Cloudflare Browser Run /markdown failed (${response.status}): ${body.slice(0, 300)}`,
      response.status,
      body,
    );
  }

  const payload = (await response.json()) as {
    success?: boolean;
    result?: string;
    errors?: Array<{ message?: string }>;
  };

  if (payload.success === false) {
    const message =
      payload.errors
        ?.map((e) => e.message)
        .filter(Boolean)
        .join("; ") || "Unknown Cloudflare Browser Run error";
    throw new Error(message);
  }

  const fullMarkdown = typeof payload.result === "string" ? payload.result : "";
  const limit = Math.max(500, Math.min(maxCharacters, 20_000));
  const truncated = fullMarkdown.length > limit;
  const markdown = truncated ? fullMarkdown.slice(0, limit) : fullMarkdown;

  return {
    url: safeUrl,
    markdown,
    truncated,
  };
}

/**
 * Fast stateless Cloudflare Browser Run REST call to capture a JPEG screenshot
 * of a public page without provisioning a stateful CDP session.
 */
export async function fetchCloudflareScreenshot(
  rawUrl: string,
  options?: {
    fullPage?: boolean;
    caption?: string;
    signal?: AbortSignal;
  },
): Promise<BrowserScreenshot> {
  const safeUrl = assertSafeBrowserUrl(rawUrl).toString();
  const { accountId, apiToken } = getCloudflareCredentials();

  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${accountId}/browser-run/screenshot`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      url: safeUrl,
      viewport: {
        width: 1280,
        height: 720,
      },
      gotoOptions: {
        waitUntil: "networkidle2",
      },
      screenshotOptions: {
        type: "jpeg",
        quality: 80,
        fullPage: options?.fullPage ?? false,
      },
    }),
    signal: options?.signal,
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new CloudflareHttpError(
      `Cloudflare Browser Run /screenshot failed (${response.status}): ${body.slice(0, 300)}`,
      response.status,
      body,
    );
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  const imageDataUrl = `data:image/jpeg;base64,${bytes.toString("base64")}`;

  return {
    url: safeUrl,
    caption: options?.caption,
    imageDataUrl,
  };
}

/**
 * Fetches the rrweb session recording for a finished Cloudflare Browser Run
 * session. Returns `status: "processing"` if Cloudflare is still finalizing
 * the recording (HTTP 404).
 */
export async function fetchCloudflareSessionRecording(
  sessionId: string,
): Promise<CloudflareSessionRecordingResult> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const safeSessionId = encodeURIComponent(sessionId);
  const endpoint = `${CLOUDFLARE_API_BASE}/accounts/${accountId}/browser-run/recording/${safeSessionId}`;

  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
    cache: "no-store",
  });

  if (response.status === 404) {
    return { status: "processing", sessionId };
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new CloudflareHttpError(
      `Failed to fetch Cloudflare session recording (${response.status}): ${body.slice(0, 300)}`,
      response.status,
      body,
    );
  }

  const payload = (await response.json()) as {
    success?: boolean;
    result?: {
      events?: Record<string, unknown[]>;
    };
    events?: Record<string, unknown[]>;
    errors?: Array<{ message?: string }>;
  };

  if (payload.success === false) {
    const message =
      payload.errors
        ?.map((e) => e.message)
        .filter(Boolean)
        .join("; ") || "Failed to load session recording";
    throw new Error(message);
  }

  const eventsByTarget = payload.result?.events ?? payload.events ?? {};
  const targets: CloudflareRecordingTarget[] = Object.entries(eventsByTarget)
    .filter(([, events]) => Array.isArray(events) && events.length >= 2)
    .map(([targetId, events]) => ({ targetId, events }));

  if (targets.length === 0) {
    return { status: "processing", sessionId };
  }

  return {
    status: "ready",
    sessionId,
    targets,
  };
}
