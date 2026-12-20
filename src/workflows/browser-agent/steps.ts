import { google } from "@ai-sdk/google";
import type { LanguageModel } from "ai";
import { FatalError, RetryableError } from "workflow";
import * as z from "zod";
import {
  acquireCloudflareBrowserSession,
  CloudflareHttpError,
  fetchCloudflareMarkdown,
  releaseCloudflareBrowserSession,
  withCloudflareStagehand,
} from "@/modules/browser/cloudflare";
import { assertSafeBrowserUrl } from "@/modules/browser/security";
import type {
  BrowserScreenshot,
  CloudflareBrowserSession,
} from "@/modules/browser/types";

const BROWSER_AGENT_MODEL = "gemini-3.1-flash-lite";
const MAX_TEXT_CHARS = 8_000;

function classifyBrowserError(error: unknown): never {
  if (error instanceof CloudflareHttpError) {
    if (error.status === 429) {
      throw new RetryableError(error.message, { retryAfter: "15s" });
    }
    if (error.status >= 400 && error.status < 500) {
      throw new FatalError(error.message);
    }
    throw error;
  }

  if (error instanceof Error) {
    const msg = error.message;
    if (
      msg.includes("Invalid URL") ||
      msg.includes("Unsupported URL protocol") ||
      msg.includes("is not allowed") ||
      msg.includes("not configured")
    ) {
      throw new FatalError(msg);
    }
  }

  throw error;
}

/**
 * Step-backed model factory for WorkflowAgent so the Google provider instance
 * is constructed inside each model step and never needs to be serialized.
 */
export async function getBrowserAgentModel(): Promise<LanguageModel> {
  "use step";
  return google(BROWSER_AGENT_MODEL);
}

export async function acquireBrowserSessionStep(
  keepAliveMs = 600_000,
): Promise<CloudflareBrowserSession> {
  "use step";
  try {
    return await acquireCloudflareBrowserSession(keepAliveMs);
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function releaseBrowserSessionStep(
  sessionId: string,
): Promise<{ released: true; sessionId: string }> {
  "use step";
  try {
    await releaseCloudflareBrowserSession(sessionId);
    return { released: true, sessionId };
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function browserNavigateStep(
  session: CloudflareBrowserSession,
  input: { url: string },
): Promise<{ url: string; title: string }> {
  "use step";
  try {
    const safeUrl = assertSafeBrowserUrl(input.url).toString();
    return await withCloudflareStagehand(session, async ({ page }) => {
      await page.goto(safeUrl, {
        waitUntil: "domcontentloaded",
        timeoutMs: 30_000,
      });
      const title = await page.title();
      const currentUrl = page.url();
      return {
        url: currentUrl,
        title,
      };
    });
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function browserActStep(
  session: CloudflareBrowserSession,
  input: { instruction: string },
): Promise<{
  success: boolean;
  message: string;
  actionDescription: string;
  currentUrl: string;
}> {
  "use step";
  try {
    return await withCloudflareStagehand(
      session,
      async ({ stagehand, page }) => {
        const result = await stagehand.act(input.instruction, {
          timeout: 30_000,
        });
        return {
          success: result.success,
          message: result.message,
          actionDescription: result.actionDescription,
          currentUrl: page.url(),
        };
      },
    );
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function browserObserveStep(
  session: CloudflareBrowserSession,
  input: { instruction?: string },
): Promise<{
  currentUrl: string;
  elements: Array<{
    description: string;
    method?: string;
    selector: string;
  }>;
}> {
  "use step";
  try {
    return await withCloudflareStagehand(
      session,
      async ({ stagehand, page }) => {
        const actions = input.instruction
          ? await stagehand.observe(input.instruction, {
              timeout: 30_000,
            })
          : await stagehand.observe({
              timeout: 30_000,
            });
        return {
          currentUrl: page.url(),
          elements: actions.slice(0, 25).map((item) => ({
            description: item.description,
            method: item.method,
            selector: item.selector,
          })),
        };
      },
    );
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function browserExtractStep(
  session: CloudflareBrowserSession,
  input: { instruction: string },
): Promise<{
  currentUrl: string;
  title: string;
  extracted: string;
  truncated: boolean;
}> {
  "use step";
  try {
    return await withCloudflareStagehand(
      session,
      async ({ stagehand, page }) => {
        const result = await stagehand.extract(
          input.instruction,
          z.object({
            content: z
              .string()
              .describe("The extracted information answering the instruction."),
          }),
          { timeout: 30_000 },
        );

        const raw = result.content ?? "";
        const truncated = raw.length > MAX_TEXT_CHARS;
        return {
          currentUrl: page.url(),
          title: await page.title(),
          extracted: truncated ? raw.slice(0, MAX_TEXT_CHARS) : raw,
          truncated,
        };
      },
    );
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function browserScreenshotStep(
  session: CloudflareBrowserSession,
  input: { fullPage?: boolean; caption?: string },
): Promise<BrowserScreenshot> {
  "use step";
  try {
    return await withCloudflareStagehand(session, async ({ page }) => {
      const bytes = await page.screenshot({
        type: "jpeg",
        quality: 80,
        fullPage: input.fullPage ?? false,
      });
      const currentUrl = page.url();
      const imageDataUrl = `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
      return {
        url: currentUrl,
        caption: input.caption,
        imageDataUrl,
      };
    });
  } catch (error) {
    classifyBrowserError(error);
  }
}

export async function cloudflareReadPageStep(input: {
  url: string;
  maxCharacters?: number;
}): Promise<{ url: string; markdown: string; truncated: boolean }> {
  "use step";
  try {
    return await fetchCloudflareMarkdown(input.url, input.maxCharacters);
  } catch (error) {
    classifyBrowserError(error);
  }
}
