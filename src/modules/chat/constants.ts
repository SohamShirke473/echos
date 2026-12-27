import { isToolUIPart, type UIMessage } from "ai";

export const DEFAULT_MODEL = "gemini-3.1-flash-lite";
export const MESSAGE_EMBEDDING_MODEL = "gemini-embedding-001";
export const MESSAGE_EMBEDDING_DIMENSIONS = 768;

export const COMPLETED_TOOL_STATES = new Set([
  "output-available",
  "output-error",
  "output-denied",
]);

/**
 * Strips incomplete tool parts and heavy binary/screenshot/token payloads from
 * assistant message parts before sending them to the model or summarizer.
 */
export function sanitizeAssistantParts(
  parts: UIMessage["parts"],
): UIMessage["parts"] {
  return parts
    .filter(
      (part) => !isToolUIPart(part) || COMPLETED_TOOL_STATES.has(part.state),
    )
    .map((part) => {
      if (
        !("output" in part) ||
        !part.output ||
        typeof part.output !== "object"
      ) {
        return part;
      }
      const out = part.output as Record<string, unknown>;
      if (
        typeof out.imageDataUrl !== "string" &&
        !Array.isArray(out.screenshots) &&
        typeof out.recordingToken !== "string" &&
        typeof out.runToken !== "string"
      ) {
        return part;
      }
      const {
        imageDataUrl: _img,
        recordingToken: _recTok,
        runToken: _runTok,
        screenshots,
        ...rest
      } = out;
      return {
        ...part,
        output: {
          ...rest,
          ...(typeof out.imageDataUrl === "string"
            ? { displayedInChat: true }
            : {}),
          ...(Array.isArray(screenshots)
            ? {
                screenshotCount: screenshots.length,
                screenshotsDisplayedInChat: screenshots.length > 0,
              }
            : {}),
        },
      };
    }) as UIMessage["parts"];
}
