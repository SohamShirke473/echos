import type { UIMessage } from "ai";

const MAX_SEARCH_TEXT_CHARS = 4_000;

const TRIVIAL_MESSAGES = new Set([
  "hi",
  "hello",
  "hey",
  "ok",
  "okay",
  "k",
  "thanks",
  "thank you",
  "thx",
  "bye",
  "yes",
  "no",
  "yep",
  "nope",
  "sure",
  "cool",
  "nice",
  "great",
  "got it",
]);

export function extractMessageSearchText(parts: UIMessage["parts"]): string {
  const chunks: string[] = [];

  for (const part of parts) {
    if (part.type === "text" && typeof part.text === "string") {
      const cleaned = part.text.trim();
      if (cleaned.length > 0) {
        chunks.push(cleaned);
      }
    }
  }

  const combined = chunks.join("\n").replace(/\s+/g, " ").trim();
  if (combined.length > MAX_SEARCH_TEXT_CHARS) {
    return combined.slice(0, MAX_SEARCH_TEXT_CHARS);
  }
  return combined;
}

export function shouldEmbedSearchText(searchText: string): boolean {
  const trimmed = searchText.trim();
  if (trimmed.length < 4) {
    return false;
  }
  const normalized = trimmed.toLowerCase().replace(/[.!?]+$/g, "");
  if (TRIVIAL_MESSAGES.has(normalized)) {
    return false;
  }
  return true;
}
