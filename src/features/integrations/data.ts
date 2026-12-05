import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  botComposioSessions,
  botConnections,
  bots,
  type ConnectionStatus,
  connections,
} from "@/db/schema";
import type {
  ActiveBotConnection,
  BotConnectionAccess,
  ConnectedIntegration,
} from "./schema";

export async function getUserConnections(
  userId: string,
): Promise<ConnectedIntegration[]> {
  const rows = await db
    .select({
      id: connections.id,
      toolkitSlug: connections.toolkitSlug,
      toolkitName: connections.toolkitName,
      toolkitLogo: connections.toolkitLogo,
      status: connections.status,
    })
    .from(connections)
    .where(eq(connections.userId, userId))
    .orderBy(asc(connections.toolkitName));

  return rows;
}

export async function getConnectionAccountForUser(
  connectionId: string,
  userId: string,
): Promise<{ id: string; connectedAccountId: string } | null> {
  const [row] = await db
    .select({
      id: connections.id,
      connectedAccountId: connections.connectedAccountId,
    })
    .from(connections)
    .where(
      and(eq(connections.id, connectionId), eq(connections.userId, userId)),
    )
    .limit(1);

  return row ?? null;
}

export async function getBotConnectionAccess(
  botId: string,
  userId: string,
): Promise<BotConnectionAccess[] | null> {
  const [bot] = await db
    .select({ id: bots.id })
    .from(bots)
    .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
    .limit(1);

  if (!bot) {
    return null;
  }

  const rows = await db
    .select({
      id: connections.id,
      toolkitSlug: connections.toolkitSlug,
      toolkitName: connections.toolkitName,
      toolkitLogo: connections.toolkitLogo,
      status: connections.status,
      enabledBotId: botConnections.botId,
    })
    .from(connections)
    .leftJoin(
      botConnections,
      and(
        eq(botConnections.connectionId, connections.id),
        eq(botConnections.botId, botId),
      ),
    )
    .where(eq(connections.userId, userId))
    .orderBy(asc(connections.toolkitName));

  return rows.map(({ enabledBotId, ...row }) => ({
    ...row,
    enabled: enabledBotId !== null,
  }));
}

export async function getActiveBotConnections(
  botId: string,
  userId: string,
): Promise<ActiveBotConnection[]> {
  return db
    .select({
      toolkitSlug: connections.toolkitSlug,
      toolkitName: connections.toolkitName,
      connectedAccountId: connections.connectedAccountId,
    })
    .from(botConnections)
    .innerJoin(connections, eq(connections.id, botConnections.connectionId))
    .innerJoin(bots, eq(bots.id, botConnections.botId))
    .where(
      and(
        eq(botConnections.botId, botId),
        eq(bots.userId, userId),
        eq(connections.userId, userId),
        eq(connections.status, "ACTIVE"),
      ),
    )
    .orderBy(asc(connections.toolkitName));
}

export async function setBotConnectionAccess({
  botId,
  userId,
  connectionId,
  enabled,
}: {
  botId: string;
  userId: string;
  connectionId: string;
  enabled: boolean;
}): Promise<{ success: true } | { success: false; error: string }> {
  const [bot] = await db
    .select({ id: bots.id })
    .from(bots)
    .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
    .limit(1);

  if (!bot) {
    return { success: false, error: "This bot could not be found." };
  }

  const [connection] = await db
    .select({ id: connections.id, status: connections.status })
    .from(connections)
    .where(
      and(eq(connections.id, connectionId), eq(connections.userId, userId)),
    )
    .limit(1);

  if (!connection) {
    return { success: false, error: "This connection could not be found." };
  }

  if (enabled && connection.status !== "ACTIVE") {
    return {
      success: false,
      error: "Reconnect this app before giving it to a bot.",
    };
  }

  if (enabled) {
    await db
      .insert(botConnections)
      .values({ botId, connectionId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(botConnections)
      .where(
        and(
          eq(botConnections.botId, botId),
          eq(botConnections.connectionId, connectionId),
        ),
      );
  }

  // The cached session was scoped to the old allowlist. Drop it so the next
  // chat run rebuilds access from the current grants.
  await deleteBotComposioSession(botId);

  return { success: true };
}

export async function upsertConnection(input: {
  userId: string;
  toolkitSlug: string;
  toolkitName: string;
  toolkitLogo: string | null;
  connectedAccountId: string;
  authConfigId: string | null;
  status: ConnectionStatus;
}): Promise<void> {
  await db
    .insert(connections)
    .values(input)
    .onConflictDoUpdate({
      target: [connections.userId, connections.toolkitSlug],
      set: {
        toolkitName: input.toolkitName,
        toolkitLogo: input.toolkitLogo,
        connectedAccountId: input.connectedAccountId,
        authConfigId: input.authConfigId,
        status: input.status,
        updatedAt: new Date(),
      },
    });
}

export async function deleteConnectionForUser(
  connectionId: string,
  userId: string,
): Promise<boolean> {
  const botRows = await db
    .select({ botId: botConnections.botId })
    .from(botConnections)
    .innerJoin(connections, eq(connections.id, botConnections.connectionId))
    .where(
      and(
        eq(botConnections.connectionId, connectionId),
        eq(connections.userId, userId),
      ),
    );

  const deleted = await db
    .delete(connections)
    .where(
      and(eq(connections.id, connectionId), eq(connections.userId, userId)),
    )
    .returning({ id: connections.id });

  if (deleted.length === 0) {
    return false;
  }

  await deleteBotComposioSessions(botRows.map((row) => row.botId));

  return true;
}

export async function getBotComposioSession(
  botId: string,
): Promise<{ sessionId: string; signature: string } | null> {
  const [row] = await db
    .select({
      sessionId: botComposioSessions.sessionId,
      signature: botComposioSessions.signature,
    })
    .from(botComposioSessions)
    .where(eq(botComposioSessions.botId, botId))
    .limit(1);

  return row ?? null;
}

export async function saveBotComposioSession({
  botId,
  sessionId,
  signature,
}: {
  botId: string;
  sessionId: string;
  signature: string;
}): Promise<void> {
  await db
    .insert(botComposioSessions)
    .values({ botId, sessionId, signature })
    .onConflictDoUpdate({
      target: botComposioSessions.botId,
      set: { sessionId, signature, updatedAt: new Date() },
    });
}

export async function deleteBotComposioSession(botId: string): Promise<void> {
  await db
    .delete(botComposioSessions)
    .where(eq(botComposioSessions.botId, botId));
}

export async function deleteBotComposioSessions(
  botIds: string[],
): Promise<void> {
  if (botIds.length === 0) {
    return;
  }

  await db
    .delete(botComposioSessions)
    .where(inArray(botComposioSessions.botId, botIds));
}
