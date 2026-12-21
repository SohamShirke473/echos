import "server-only";

import { type ToolSet, tool } from "ai";
import { start } from "workflow/api";
import * as z from "zod";
import { browserAgentWorkflow } from "@/workflows/browser-agent/workflow";
import {
  fetchCloudflareMarkdown,
  fetchCloudflareScreenshot,
  isBrowserEnabled,
} from "./cloudflare";
import { signBrowserResourceToken } from "./security";

const CHAT_WORKFLOW_WAIT_TIMEOUT_MS = 95_000;

export function createBrowserTools(options: { ownerId: string }): ToolSet {
  if (!isBrowserEnabled()) {
    return {};
  }

  const { ownerId } = options;

  return {
    browserReadPage: tool({
      description:
        "Render a JavaScript-heavy web page using Cloudflare Browser Run REST API and return its clean Markdown content. Use this for single-page reads when Exa cannot render dynamic JS content and no clicking or form interaction is needed.",
      inputSchema: z.object({
        url: z
          .url()
          .describe("The public http(s) URL to render in a headless browser."),
        maxCharacters: z
          .number()
          .int()
          .min(500)
          .max(20_000)
          .default(10_000)
          .describe("Maximum number of Markdown characters to return."),
      }),
      execute: async ({ url, maxCharacters }, { abortSignal }) => {
        try {
          return await fetchCloudflareMarkdown(url, maxCharacters, {
            signal: abortSignal,
          });
        } catch (error) {
          console.error("Cloudflare browserReadPage failed:", error);
          return {
            url,
            markdown: "",
            truncated: false,
            error:
              error instanceof Error
                ? error.message
                : "Failed to render page with Cloudflare Browser Run.",
          };
        }
      },
    }),

    browserScreenshot: tool({
      description:
        "Capture a visual screenshot of a public web page using Cloudflare Browser Run and display it directly to the user in chat.",
      inputSchema: z.object({
        url: z
          .url()
          .describe("The public http(s) URL to capture a screenshot of."),
        fullPage: z
          .boolean()
          .default(false)
          .describe(
            "Capture the full scrollable page instead of just the viewport.",
          ),
        caption: z
          .string()
          .max(200)
          .optional()
          .describe("Optional short caption to show below the screenshot."),
      }),
      execute: async ({ url, fullPage, caption }, { abortSignal }) => {
        try {
          const shot = await fetchCloudflareScreenshot(url, {
            fullPage,
            caption,
            signal: abortSignal,
          });
          return {
            captured: true,
            url: shot.url,
            caption: shot.caption ?? null,
            imageDataUrl: shot.imageDataUrl,
          };
        } catch (error) {
          console.error("Cloudflare browserScreenshot failed:", error);
          return {
            captured: false,
            url,
            caption: caption ?? null,
            imageDataUrl: null,
            error:
              error instanceof Error
                ? error.message
                : "Failed to capture screenshot with Cloudflare Browser Run.",
          };
        }
      },
      toModelOutput: ({ output }) => {
        const record = output as Record<string, unknown>;
        return {
          type: "json",
          value: {
            captured: output.captured,
            url: output.url,
            caption: output.caption,
            displayedInChat:
              Boolean(output.imageDataUrl) || Boolean(record.displayedInChat),
            ...(output.error ? { error: output.error } : {}),
          },
        };
      },
    }),

    runBrowserTask: tool({
      description:
        "Launch a durable AI headless browser agent (Stagehand + Cloudflare Browser Run) to perform multi-step interactive web tasks such as navigating SPAs, clicking UI controls, filling forms, filtering tables, or extracting live data. Survives transient errors via durable Workflow steps.",
      inputSchema: z.object({
        task: z
          .string()
          .min(5)
          .max(1000)
          .describe(
            "Clear description of what the browser agent should accomplish and return.",
          ),
        startUrl: z
          .url()
          .optional()
          .describe("Optional starting URL to open first."),
        maxSteps: z
          .number()
          .int()
          .min(2)
          .max(16)
          .default(10)
          .describe("Maximum number of durable agent reasoning/tool steps."),
      }),
      execute: async ({ task, startUrl, maxSteps }, { abortSignal }) => {
        try {
          if (abortSignal?.aborted) {
            return {
              runId: null,
              runToken: null,
              timedOutInChat: false,
              summary: "",
              finalUrl: startUrl ?? null,
              stepsUsed: 0,
              sessionId: null,
              recordingToken: null,
              screenshots: [],
              error: "Browser task was aborted.",
            };
          }

          const run = await start(browserAgentWorkflow, [
            { task, startUrl, maxSteps },
          ]);
          const runToken = signBrowserResourceToken("run", ownerId, run.runId);

          let timeoutId: ReturnType<typeof setTimeout> | undefined;
          let onAbort: (() => void) | undefined;
          const returnValuePromise = run.returnValue;

          const result = await Promise.race([
            returnValuePromise,
            new Promise<"timeout">((resolve) => {
              timeoutId = setTimeout(
                () => resolve("timeout"),
                CHAT_WORKFLOW_WAIT_TIMEOUT_MS,
              );
            }),
            new Promise<"aborted">((resolve) => {
              if (!abortSignal) return;
              if (abortSignal.aborted) {
                resolve("aborted");
                return;
              }
              onAbort = () => resolve("aborted");
              abortSignal.addEventListener("abort", onAbort, { once: true });
            }),
          ]).finally(() => {
            if (timeoutId) clearTimeout(timeoutId);
            if (onAbort && abortSignal) {
              abortSignal.removeEventListener("abort", onAbort);
            }
          });

          if (result === "timeout" || result === "aborted") {
            void returnValuePromise.catch(() => {});
            return {
              runId: run.runId,
              runToken,
              timedOutInChat: result === "timeout",
              summary:
                result === "aborted"
                  ? "The browser task wait was aborted."
                  : "The browser task is still running in the background and exceeded the chat response wait window. You can ask to retry with fewer steps or a more specific target.",
              finalUrl: startUrl ?? null,
              stepsUsed: 0,
              sessionId: null,
              recordingToken: null,
              screenshots: [],
            };
          }

          return {
            runId: run.runId,
            runToken,
            timedOutInChat: false,
            ...result,
            recordingToken: result.sessionId
              ? signBrowserResourceToken("recording", ownerId, result.sessionId)
              : null,
          };
        } catch (error) {
          console.error("Durable browserAgentWorkflow failed:", error);
          return {
            runId: null,
            runToken: null,
            timedOutInChat: false,
            summary: "",
            finalUrl: startUrl ?? null,
            stepsUsed: 0,
            sessionId: null,
            recordingToken: null,
            screenshots: [],
            error:
              error instanceof Error
                ? error.message
                : "Durable browser agent failed unexpectedly.",
          };
        }
      },
      toModelOutput: ({ output }) => {
        const record = output as Record<string, unknown>;
        const screenshotCount = Array.isArray(output.screenshots)
          ? output.screenshots.length
          : typeof record.screenshotCount === "number"
            ? record.screenshotCount
            : 0;
        return {
          type: "json",
          value: {
            runId: output.runId ?? null,
            timedOutInChat: Boolean(output.timedOutInChat),
            summary: output.summary ?? "",
            finalUrl: output.finalUrl ?? null,
            stepsUsed: output.stepsUsed ?? 0,
            recordingAvailable:
              Boolean(output.sessionId) || Boolean(record.recordingAvailable),
            screenshotCount,
            screenshotsDisplayedInChat: screenshotCount > 0,
            ...("error" in output && output.error
              ? { error: output.error }
              : {}),
          },
        };
      },
    }),
  };
}
