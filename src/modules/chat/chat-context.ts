import "server-only";

import {
  convertToModelMessages,
  createSummaryMessage,
  mapToolResults,
  type ToolSet,
  validateModelMessages,
} from "ai";
import type { searchMemoriesForBot } from "@/modules/memories/server";
import { getTextFromParts } from "./chat-request";
import { sanitizeAssistantParts } from "./constants";
import type { ChatUIMessage } from "./types";

const OLD_TOOL_RESULT_KEEP_EXCHANGES = 2;
const OLD_TOOL_RESULT_MAX_CHARS = 1_500;

interface BotLike {
  id: string;
  name: string;
  job: string;
  systemPrompt: string;
}

export function remapGroupMessages(params: {
  messages: ChatUIMessage[];
  respondingBotId: string;
  botNameById: Map<string, string>;
}): ChatUIMessage[] {
  return params.messages.map((msg) => {
    if (msg.role !== "assistant") {
      return msg;
    }

    const senderBotId = msg.metadata?.senderBotId;
    if (senderBotId === params.respondingBotId) {
      return msg;
    }

    const speakerName =
      (senderBotId ? params.botNameById.get(senderBotId) : null) ??
      "Another bot";
    const text = getTextFromParts(msg.parts);

    return {
      ...msg,
      role: "user",
      parts: [{ type: "text", text: `[${speakerName}]: ${text}` }],
    };
  });
}

export function sanitizeMessagesForModel(
  messagesForModel: ChatUIMessage[],
): ChatUIMessage[] {
  return messagesForModel
    .map((msg) => {
      if (msg.role !== "assistant") return msg;
      return {
        ...msg,
        parts: sanitizeAssistantParts(msg.parts),
      };
    })
    .filter((msg) => !(msg.role === "assistant" && msg.parts.length === 0));
}

export function trimHistoricalToolResults<
  M extends Parameters<typeof mapToolResults>[0][number],
>(modelMessages: M[]): M[] {
  return mapToolResults(modelMessages, ({ output, exchangesFromEnd }) => {
    if (exchangesFromEnd <= OLD_TOOL_RESULT_KEEP_EXCHANGES) {
      return;
    }

    if (
      output.type === "text" &&
      output.value.length > OLD_TOOL_RESULT_MAX_CHARS
    ) {
      return {
        type: "text",
        value: `${output.value.slice(0, OLD_TOOL_RESULT_MAX_CHARS)}\n...[older tool output truncated; use searchChatHistory if exact details are needed]`,
      };
    }

    if (output.type === "json") {
      const serialized = JSON.stringify(output.value);
      if (serialized && serialized.length > OLD_TOOL_RESULT_MAX_CHARS) {
        return {
          type: "text",
          value: `${serialized.slice(0, OLD_TOOL_RESULT_MAX_CHARS)}\n...[older tool JSON truncated; use searchChatHistory if exact details are needed]`,
        };
      }
    }
  });
}

export async function prepareModelMessages(params: {
  messages: ChatUIMessage[];
  tools: ToolSet;
  compactedSummary: string | null;
}) {
  const sanitized = sanitizeMessagesForModel(params.messages);
  const rawModelMessages = await convertToModelMessages(sanitized, {
    tools: params.tools,
  });

  const trimmedModelMessages = trimHistoricalToolResults(rawModelMessages);
  const validated = validateModelMessages({
    messages: trimmedModelMessages,
    previousMessages: rawModelMessages,
  });

  const baseModelMessages = validated.valid
    ? validated.messages
    : rawModelMessages;

  if (!validated.valid) {
    console.warn(
      "Model message validation failed after trimming; falling back to untrimmed messages:",
      validated.issues,
    );
  }

  return params.compactedSummary
    ? [
        createSummaryMessage(
          `Summary of earlier messages in this conversation:\n${params.compactedSummary}`,
        ),
        ...baseModelMessages,
      ]
    : baseModelMessages;
}

export function buildBotInstructions(params: {
  channelType: "dm" | "group";
  channelName: string | null;
  respondingBot: BotLike;
  activeBots: BotLike[];
  isFinalTurn?: boolean;
  retrievedMemories: Awaited<ReturnType<typeof searchMemoriesForBot>>;
  webSearchEnabled: boolean;
  browserEnabled: boolean;
  connectedApps: Array<{ displayName: string; toolkitSlug: string }>;
}): string {
  const sections: string[] = [];

  if (params.channelType === "group") {
    const otherBots = params.activeBots.filter(
      (bot) => bot.id !== params.respondingBot.id,
    );
    const memberList =
      otherBots.length > 0
        ? otherBots.map((bot) => `@${bot.name} (${bot.job})`).join(", ")
        : "none";
    const handoffInstruction = params.isFinalTurn
      ? "This is the final response in this turn. Wrap up cleanly and do not @mention any other bots."
      : "You may tag another bot with @BotName only when you genuinely want them to chime in or respond next. Never tag yourself.";

    sections.push(
      [
        `You are ${params.respondingBot.name} (${params.respondingBot.job}) participating in a group chat named "${params.channelName ?? "Group"}".`,
        `Other bots in this group: ${memberList}.`,
        `${handoffInstruction} Do not prefix your response with your own name.`,
        "",
        params.respondingBot.systemPrompt,
      ].join("\n"),
    );
  } else {
    sections.push(params.respondingBot.systemPrompt);
  }

  const memoryLines =
    params.retrievedMemories.length > 0
      ? params.retrievedMemories
          .map(
            (item) => `- [id: ${item.id}] (${item.category}) ${item.content}`,
          )
          .join("\n")
      : "- None retrieved for this message.";

  sections.push(
    [
      "## Long-term Memory",
      "Relevant memories you have saved for this user:",
      memoryLines,
      "",
      "You have memory tools (`saveMemory`, `updateMemory`, `deleteMemory`, `searchMemories`).",
      "- **Be proactive—do NOT wait for the user to ask you to remember.** Whenever the user explains something or shares useful context (how their project/system/workflow works, domain rules or concepts they explain, tech stack, preferences, goals, standing instructions, personal background, or decisions), immediately call `saveMemory` in the background during your turn.",
      "- If the user explains multiple distinct facts or concepts in one message, save each as its own concise, self-contained memory.",
      "- If new information refines, clarifies, or supersedes a memory listed above, proactively call `updateMemory` with its `id` instead of creating a duplicate.",
      "- Call `deleteMemory` if a saved memory is contradicted/outdated or the user asks you to forget it.",
      "- Save silently as part of answering—do not announce 'I saved that to memory' in your reply unless the user explicitly asked you to remember it.",
      "- Skip saving only for pure greetings, acknowledgments, or one-off questions that reveal no reusable context.",
    ].join("\n"),
  );

  sections.push(
    [
      "## Conversation History Search",
      "Older messages may be summarized or omitted from the active context window.",
      "You have the `searchChatHistory` tool to semantically search earlier messages in this thread, other threads in this channel, or across all chats whenever the user asks about exact earlier details, links, decisions, or code.",
    ].join("\n"),
  );

  if (params.webSearchEnabled) {
    sections.push(
      [
        "## Web Search",
        "You have default web search tools (`webSearch`, `getWebPageContents`) powered by Exa.",
        "- Use `webSearch` when the user asks about recent events, up-to-date facts, current documentation, or anything that benefits from live web verification.",
        "- Use `getWebPageContents` when the user shares specific URLs or when you need deeper content from a search result page.",
        "- Cite sources inline using markdown links (`[Title](url)`) whenever you rely on web search results.",
      ].join("\n"),
    );
  }

  if (params.browserEnabled) {
    sections.push(
      [
        "## Headless Browser (Cloudflare + Stagehand)",
        "You have durable headless browser tools (`browserReadPage`, `browserScreenshot`, `runBrowserTask`) backed by Cloudflare Browser Run and Stagehand.",
        "- Prefer `webSearch` / `getWebPageContents` for normal web searches and static articles.",
        "- Use `browserReadPage` when a page requires JavaScript rendering to read cleanly.",
        "- Use `browserScreenshot` when the user asks to see a screenshot of a URL (it renders the image directly in chat—do not paste raw base64 or embed markdown images `![...](url)` pointing to webpage URLs).",
        "- Use `runBrowserTask` for multi-step interactive tasks (clicking buttons, navigating SPAs, filtering tables, filling public forms, or taking screenshots after interacting with a page).",
        "- Cite source URLs inline when reporting findings from the browser.",
      ].join("\n"),
    );
  }

  if (params.connectedApps.length > 0) {
    const appList = params.connectedApps
      .map((conn) => `- ${conn.displayName} (${conn.toolkitSlug})`)
      .join("\n");

    sections.push(
      [
        "## Connected Apps (MCP Tools)",
        "You have live tool access to the following workspace connections:",
        appList,
        "Use the available MCP tools when the user asks to read, search, or act on these apps.",
      ].join("\n"),
    );
  }

  return sections.join("\n\n");
}
