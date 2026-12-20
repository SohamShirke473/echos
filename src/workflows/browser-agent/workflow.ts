import { type ModelCallStreamPart, WorkflowAgent } from "@ai-sdk/workflow";
import { isStepCount, tool } from "ai";
import { getWritable } from "workflow";
import * as z from "zod";
import type {
  BrowserAgentTaskInput,
  BrowserAgentTaskResult,
  BrowserScreenshot,
} from "@/modules/browser/types";
import {
  acquireBrowserSessionStep,
  browserActStep,
  browserExtractStep,
  browserNavigateStep,
  browserObserveStep,
  browserScreenshotStep,
  cloudflareReadPageStep,
  getBrowserAgentModel,
  releaseBrowserSessionStep,
} from "./steps";

const BROWSER_AGENT_INSTRUCTIONS = [
  "You are a durable headless browser agent powered by Stagehand on Cloudflare Browser Run.",
  "Complete the user's web task accurately and efficiently using the available browser tools:",
  "- Use `browserNavigate` to open a URL.",
  "- Use `browserObserve` to inspect interactive elements on complex pages before acting.",
  "- Use `browserAct` to click buttons, fill forms, filter, paginate, or interact with UI controls.",
  "- Use `browserExtract` to extract specific structured or textual information from the current page.",
  "- Use `browserScreenshot` to capture a visual screenshot of the current page to show the user.",
  "- Use `cloudflareReadPage` for fast, stateless Markdown reading of a separate reference URL without disturbing the active browser tab.",
  "",
  "Rules:",
  "- If you hit a CAPTCHA, anti-bot wall, or login screen you do not have credentials for, stop immediately and report it clearly instead of retrying in a loop.",
  "- Stay focused on the requested task and return a concise, factual summary with source URLs.",
].join("\n");

export async function browserAgentWorkflow(
  input: BrowserAgentTaskInput,
): Promise<BrowserAgentTaskResult> {
  "use workflow";

  const session = await acquireBrowserSessionStep(600_000);
  let lastKnownUrl: string | null = input.startUrl ?? null;
  const screenshots: BrowserScreenshot[] = [];

  try {
    if (input.startUrl) {
      const nav = await browserNavigateStep(session, { url: input.startUrl });
      lastKnownUrl = nav.url;
    }

    const agent = new WorkflowAgent({
      model: getBrowserAgentModel,
      instructions: BROWSER_AGENT_INSTRUCTIONS,
      tools: {
        browserNavigate: tool({
          description:
            "Navigate the active headless browser tab to a public http(s) URL.",
          inputSchema: z.object({
            url: z.url().describe("The public http(s) URL to open."),
          }),
          execute: async (args) => {
            const nav = await browserNavigateStep(session, args);
            lastKnownUrl = nav.url;
            return nav;
          },
        }),
        browserObserve: tool({
          description:
            "Inspect interactive elements (buttons, links, inputs) on the current page before taking an action.",
          inputSchema: z.object({
            instruction: z
              .string()
              .max(300)
              .optional()
              .describe(
                "Optional focus instruction, e.g. 'Find the search input and submit button'.",
              ),
          }),
          execute: async (args) => {
            const observed = await browserObserveStep(session, args);
            lastKnownUrl = observed.currentUrl;
            return observed;
          },
        }),
        browserAct: tool({
          description:
            "Perform a single natural-language UI action on the current page (click, type, select, scroll).",
          inputSchema: z.object({
            instruction: z
              .string()
              .min(1)
              .max(400)
              .describe(
                "Clear natural-language instruction for one UI action, e.g. 'Click the Pricing tab'.",
              ),
          }),
          execute: async (args) => {
            const acted = await browserActStep(session, args);
            lastKnownUrl = acted.currentUrl;
            return acted;
          },
        }),
        browserExtract: tool({
          description:
            "Extract specific information or structured content from the currently loaded page.",
          inputSchema: z.object({
            instruction: z
              .string()
              .min(1)
              .max(400)
              .describe("What information to extract from the current page."),
          }),
          execute: async (args) => {
            const extracted = await browserExtractStep(session, args);
            lastKnownUrl = extracted.currentUrl;
            return extracted;
          },
        }),
        browserScreenshot: tool({
          description:
            "Capture a screenshot of the current browser page so it can be displayed to the user.",
          inputSchema: z.object({
            fullPage: z
              .boolean()
              .optional()
              .describe(
                "Capture the full scrollable page instead of the viewport.",
              ),
            caption: z
              .string()
              .max(200)
              .optional()
              .describe("Short caption describing what the screenshot shows."),
          }),
          execute: async (args) => {
            const shot = await browserScreenshotStep(session, args);
            lastKnownUrl = shot.url;
            if (screenshots.length < 3) {
              screenshots.push(shot);
            }
            return {
              captured: true,
              url: shot.url,
              caption: shot.caption ?? null,
            };
          },
        }),
        cloudflareReadPage: tool({
          description:
            "Render a separate public URL via Cloudflare Browser Run REST /markdown without changing the active interactive tab.",
          inputSchema: z.object({
            url: z.url().describe("The public http(s) URL to render."),
            maxCharacters: z.number().int().min(500).max(20_000).optional(),
          }),
          execute: async (args) => {
            return await cloudflareReadPageStep(args);
          },
        }),
      },
    });

    const maxSteps = Math.max(2, Math.min(input.maxSteps ?? 10, 16));
    const prompt = input.startUrl
      ? `Task: ${input.task}\n\nYou have already navigated to ${lastKnownUrl ?? input.startUrl}.`
      : `Task: ${input.task}`;

    const result = await agent.stream({
      messages: [{ role: "user", content: prompt }],
      writable: getWritable<ModelCallStreamPart>(),
      stopWhen: isStepCount(maxSteps),
    });

    const summary =
      [...result.steps]
        .reverse()
        .map((step) => step.text?.trim())
        .find((text): text is string => Boolean(text)) ??
      "Browser task completed.";

    return {
      summary,
      finalUrl: lastKnownUrl,
      stepsUsed: result.steps.length,
      sessionId: session.sessionId,
      screenshots,
    };
  } finally {
    try {
      await releaseBrowserSessionStep(session.sessionId);
    } catch (error) {
      console.error(
        `Failed to release Cloudflare browser session ${session.sessionId}:`,
        error,
      );
    }
  }
}
