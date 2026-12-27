import { createIdGenerator } from "ai";
import * as z from "zod";
import { COMPLETED_TOOL_STATES, DEFAULT_MODEL } from "./constants";
import type { ChatUIMessage } from "./types";

export { COMPLETED_TOOL_STATES, DEFAULT_MODEL };

export const channelIdSchema = z.uuid();

export const generateMessageId = createIdGenerator({
  prefix: "msg",
  size: 16,
});

const incomingTextPartSchema = z.object({
  type: z.literal("text"),
  text: z.string().max(32_000),
});

export const incomingUserMessageSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  role: z.literal("user"),
  parts: z.array(incomingTextPartSchema).min(1).max(20),
});

const incomingMessageEnvelopeSchema = z
  .object({
    role: z.enum(["user", "assistant", "system"]),
    parts: z.array(z.unknown()).max(200),
  })
  .passthrough();

export const chatRequestSchema = z.object({
  id: z.string().optional(),
  channelId: z.string().optional(),
  sessionId: z.uuid().optional(),
  message: incomingMessageEnvelopeSchema.optional(),
  messages: z.array(incomingMessageEnvelopeSchema).max(500).optional(),
  mentionedBotIds: z.array(z.uuid()).optional(),
  responderBotId: z.uuid().optional(),
  isFinalTurn: z.boolean().optional(),
});

export function getTextFromParts(parts: ChatUIMessage["parts"]): string {
  return parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

export function deriveSessionTitle(text: string): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 60) {
    return cleaned || "New chat";
  }
  return `${cleaned.slice(0, 57).trimEnd()}…`;
}

export function getSafeChatErrorMessage(error: unknown): string {
  if (error && typeof error === "object") {
    const statusCode =
      "statusCode" in error && typeof error.statusCode === "number"
        ? error.statusCode
        : "status" in error && typeof error.status === "number"
          ? error.status
          : undefined;

    if (statusCode === 429) {
      return "Rate limit reached. Please wait a moment and try again.";
    }
    if (statusCode === 503 || statusCode === 502 || statusCode === 504) {
      return "The AI service is temporarily unavailable. Please try again.";
    }
    if (statusCode === 401 || statusCode === 403) {
      return "AI provider authentication failed. Check server API key configuration.";
    }
    if (statusCode === 404) {
      return `Model "${DEFAULT_MODEL}" was not found or is unavailable.`;
    }
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    const msg = error.message.trim();
    if (/quota|rate limit|resource_exhausted/i.test(msg)) {
      return "Rate limit or quota reached. Please wait a moment and try again.";
    }
    if (/timeout|timed out|aborted/i.test(msg)) {
      return "The request timed out. Please try again.";
    }
    return msg.slice(0, 240);
  }

  return "An error occurred while generating a response.";
}
