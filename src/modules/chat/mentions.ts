export interface MentionableBot {
  id: string;
  name: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extracts mentioned bot IDs from text in order of appearance.
 * - Matches longest bot names first (handles names with spaces or shared prefixes).
 * - Requires `@` to be at start-of-string or preceded by a non-word character (avoids emails).
 * - Deduplicates results while preserving mention order.
 */
export function extractMentionedBotIds(
  text: string,
  bots: MentionableBot[],
  options?: { excludeBotId?: string },
): string[] {
  if (!text || bots.length === 0) {
    return [];
  }

  const eligibleBots = options?.excludeBotId
    ? bots.filter((bot) => bot.id !== options.excludeBotId)
    : bots;

  if (eligibleBots.length === 0) {
    return [];
  }

  const sortedBots = [...eligibleBots].sort(
    (a, b) => b.name.length - a.name.length,
  );
  const nameToId = new Map<string, string>();
  for (const bot of sortedBots) {
    const key = bot.name.toLowerCase();
    if (!nameToId.has(key)) {
      nameToId.set(key, bot.id);
    }
  }

  const alternation = sortedBots.map((bot) => escapeRegExp(bot.name)).join("|");
  const pattern = new RegExp(
    `(?:^|[^\\w])@(${alternation})(?=$|[\\s.,!?;:)\\]}"'\`])`,
    "gi",
  );

  const seen = new Set<string>();
  const orderedIds: string[] = [];

  for (const match of text.matchAll(pattern)) {
    const matchedName = match[1]?.toLowerCase();
    if (!matchedName) continue;
    const botId = nameToId.get(matchedName);
    if (botId && !seen.has(botId)) {
      seen.add(botId);
      orderedIds.push(botId);
    }
  }

  return orderedIds;
}

export interface ActiveMentionQuery {
  query: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Detects an active `@query` immediately before the cursor in the composer.
 */
export function getActiveMentionQuery(
  text: string,
  cursorPosition: number,
): ActiveMentionQuery | null {
  const beforeCursor = text.slice(0, cursorPosition);
  const atIndex = beforeCursor.lastIndexOf("@");

  if (atIndex === -1) {
    return null;
  }

  if (atIndex > 0) {
    const charBeforeAt = beforeCursor[atIndex - 1];
    if (charBeforeAt && /[\w]/.test(charBeforeAt)) {
      return null;
    }
  }

  const query = beforeCursor.slice(atIndex + 1);
  if (query.includes("\n")) {
    return null;
  }

  return {
    query,
    startIndex: atIndex,
    endIndex: cursorPosition,
  };
}
