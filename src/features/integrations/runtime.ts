import "server-only";

import { createHash } from "node:crypto";
import type { ToolSet } from "ai";
import { composio } from "@/lib/composio";
import { getBotComposioSession, saveBotComposioSession } from "./data";
import type { ActiveBotConnection } from "./schema";

function buildSessionSignature(
  userId: string,
  connections: ActiveBotConnection[],
): string {
  const scopes = connections
    .map(
      (connection) =>
        `${connection.toolkitSlug}:${connection.connectedAccountId}`,
    )
    .sort();

  return createHash("sha256")
    .update(`${userId}|${scopes.join("|")}`)
    .digest("hex");
}

function getSessionScope(connections: ActiveBotConnection[]) {
  const toolkits = [...new Set(connections.map((item) => item.toolkitSlug))];
  const connectedAccounts: Record<string, string[]> = {};

  for (const connection of connections) {
    const accounts = connectedAccounts[connection.toolkitSlug] ?? [];
    accounts.push(connection.connectedAccountId);
    connectedAccounts[connection.toolkitSlug] = accounts;
  }

  return { toolkits, connectedAccounts };
}

/**
 * Build the Composio tools for one bot. The session is always scoped to the
 * bot's explicit grants, never to every connection the owner has.
 */
export async function getBotComposioTools({
  botId,
  userId,
  connections,
}: {
  botId: string;
  userId: string;
  connections: ActiveBotConnection[];
}): Promise<ToolSet> {
  if (connections.length === 0) {
    return {};
  }

  const signature = buildSessionSignature(userId, connections);
  const scope = getSessionScope(connections);
  const cached = await getBotComposioSession(botId);

  if (cached) {
    try {
      const session = await composio.sessions.use(cached.sessionId);

      if (cached.signature !== signature) {
        await session.update(scope);
        await saveBotComposioSession({
          botId,
          sessionId: session.sessionId,
          signature,
        });
      }

      return await session.tools();
    } catch (error) {
      console.warn(
        "Cached Composio session could not be reused; creating a new one",
        error,
      );
    }
  }

  const session = await composio.sessions.create(userId, {
    ...scope,
    manageConnections: false,
    sandbox: { enable: false },
  });

  await saveBotComposioSession({
    botId,
    sessionId: session.sessionId,
    signature,
  });

  return session.tools();
}

export async function deleteComposioSessionBestEffort(
  sessionId: string,
): Promise<void> {
  try {
    const session = await composio.sessions.use(sessionId);
    await session.delete({ signal: AbortSignal.timeout(5000) });
  } catch (error) {
    console.warn("Failed to delete an unused Composio session", error);
  }
}
