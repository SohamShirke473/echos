import "server-only";

import { Composio } from "@composio/core";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  type Connection,
  type ConnectionStatus,
  connections,
} from "@/db/schema";
import { env } from "@/env";

let composioSingleton: Composio | null = null;

export function getComposioClient(): Composio {
  if (!composioSingleton) {
    composioSingleton = new Composio({
      apiKey: env.COMPOSIO_API_KEY,
    });
  }
  return composioSingleton;
}

export interface CatalogToolkit {
  slug: string;
  name: string;
  description: string | null;
  logo: string | null;
  isNoAuth: boolean;
}

function mapComposioStatus(rawStatus: string | undefined): ConnectionStatus {
  const upper = (rawStatus ?? "").toUpperCase();
  if (upper === "ACTIVE") return "active";
  if (upper === "EXPIRED") return "expired";
  if (upper === "FAILED" || upper === "INACTIVE" || upper === "REVOKED") {
    return "failed";
  }
  return "pending";
}

let catalogCache: { items: CatalogToolkit[]; expiresAt: number } | null = null;

export async function listCatalogToolkits(
  search?: string,
  limit = 40,
): Promise<CatalogToolkit[]> {
  const now = Date.now();
  let allItems: CatalogToolkit[];

  if (catalogCache && catalogCache.expiresAt > now) {
    allItems = catalogCache.items;
  } else {
    const composio = getComposioClient();
    const items = await composio.toolkits.get({
      limit: 200,
      sortBy: "usage",
    });

    allItems = items.map((item) => ({
      slug: item.slug,
      name: item.name,
      description: item.meta?.description ?? null,
      logo: item.meta?.logo ?? null,
      isNoAuth: Boolean(item.noAuth),
    }));

    catalogCache = {
      items: allItems,
      expiresAt: now + 5 * 60 * 1000,
    };
  }

  const trimmed = search?.trim().toLowerCase();
  const filtered = trimmed
    ? allItems.filter(
        (item) =>
          item.name.toLowerCase().includes(trimmed) ||
          item.slug.toLowerCase().includes(trimmed) ||
          (item.description?.toLowerCase().includes(trimmed) ?? false),
      )
    : allItems;

  return filtered.slice(0, limit);
}

export async function initiateToolkitConnection(params: {
  ownerId: string;
  toolkitSlug: string;
  displayName: string;
  logoUrl?: string | null;
  callbackUrl: string;
}): Promise<{ connection: Connection; redirectUrl: string | null }> {
  const composio = getComposioClient();
  const session = await composio.create(params.ownerId);

  const connectionRequest = await session.authorize(params.toolkitSlug, {
    callbackUrl: params.callbackUrl,
  });

  const redirectUrl = connectionRequest.redirectUrl ?? null;
  const composioConnectedAccountId = connectionRequest.id ?? null;

  const existing = await db.query.connections.findFirst({
    where: {
      ownerId: params.ownerId,
      toolkitSlug: params.toolkitSlug,
    },
  });

  if (existing) {
    const [updated] = await db
      .update(connections)
      .set({
        displayName: params.displayName,
        logoUrl: params.logoUrl ?? existing.logoUrl,
        composioConnectedAccountId,
        status: redirectUrl ? "pending" : "active",
      })
      .where(
        and(
          eq(connections.id, existing.id),
          eq(connections.ownerId, params.ownerId),
        ),
      )
      .returning();

    if (!updated) {
      throw new Error("Failed to update connection");
    }

    return { connection: updated, redirectUrl };
  }

  const [created] = await db
    .insert(connections)
    .values({
      ownerId: params.ownerId,
      toolkitSlug: params.toolkitSlug,
      displayName: params.displayName,
      logoUrl: params.logoUrl ?? null,
      composioConnectedAccountId,
      status: redirectUrl ? "pending" : "active",
    })
    .returning();

  if (!created) {
    throw new Error("Failed to create connection");
  }

  return { connection: created, redirectUrl };
}

export async function syncWorkspaceConnections(
  ownerId: string,
): Promise<Connection[]> {
  const composio = getComposioClient();

  const [remoteList, localRows] = await Promise.all([
    composio.connectedAccounts.list({ userIds: [ownerId] }),
    db
      .select()
      .from(connections)
      .where(eq(connections.ownerId, ownerId))
      .orderBy(desc(connections.updatedAt)),
  ]);

  const remoteById = new Map(remoteList.items.map((item) => [item.id, item]));
  const remoteByToolkit = new Map<string, (typeof remoteList.items)[number]>();

  for (const item of remoteList.items) {
    const slug = item.toolkit?.slug?.toLowerCase();
    if (!slug) continue;
    const prev = remoteByToolkit.get(slug);
    if (!prev || (item.status === "ACTIVE" && prev.status !== "ACTIVE")) {
      remoteByToolkit.set(slug, item);
    }
  }

  const matchedRemoteIds = new Set<string>();

  for (const row of localRows) {
    const remote =
      (row.composioConnectedAccountId
        ? remoteById.get(row.composioConnectedAccountId)
        : undefined) ?? remoteByToolkit.get(row.toolkitSlug.toLowerCase());

    if (!remote) {
      continue;
    }

    matchedRemoteIds.add(remote.id);
    const nextStatus = mapComposioStatus(remote.status);
    const nextAccountId = remote.id;
    const nextAuthConfigId = remote.authConfig?.id ?? row.composioAuthConfigId;

    if (
      row.status !== nextStatus ||
      row.composioConnectedAccountId !== nextAccountId ||
      row.composioAuthConfigId !== nextAuthConfigId
    ) {
      await db
        .update(connections)
        .set({
          status: nextStatus,
          composioConnectedAccountId: nextAccountId,
          composioAuthConfigId: nextAuthConfigId,
        })
        .where(
          and(eq(connections.id, row.id), eq(connections.ownerId, ownerId)),
        );
    }
  }

  for (const remote of remoteList.items) {
    if (matchedRemoteIds.has(remote.id)) continue;
    if (remote.status !== "ACTIVE") continue;

    const slug = remote.toolkit?.slug;
    if (!slug) continue;

    const alreadyForToolkit = localRows.some(
      (row) => row.toolkitSlug.toLowerCase() === slug.toLowerCase(),
    );
    if (alreadyForToolkit) continue;

    await db
      .insert(connections)
      .values({
        ownerId,
        toolkitSlug: slug,
        displayName: slug
          .split(/[-_]+/)
          .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
          .join(" "),
        composioConnectedAccountId: remote.id,
        composioAuthConfigId: remote.authConfig?.id ?? null,
        status: "active",
      })
      .onConflictDoNothing();
  }

  return db
    .select()
    .from(connections)
    .where(eq(connections.ownerId, ownerId))
    .orderBy(desc(connections.updatedAt));
}

export async function disconnectWorkspaceConnection(
  ownerId: string,
  connectionId: string,
): Promise<boolean> {
  const existing = await db.query.connections.findFirst({
    where: {
      id: connectionId,
      ownerId,
    },
  });

  if (!existing) {
    return false;
  }

  if (existing.composioConnectedAccountId) {
    try {
      const composio = getComposioClient();
      await composio.connectedAccounts.delete(
        existing.composioConnectedAccountId,
      );
    } catch (error) {
      console.warn(
        "Failed to delete remote Composio connected account (continuing local removal):",
        error,
      );
    }
  }

  const [removed] = await db
    .delete(connections)
    .where(
      and(eq(connections.id, connectionId), eq(connections.ownerId, ownerId)),
    )
    .returning({ id: connections.id });

  return Boolean(removed);
}

export async function createBotMcpSession(params: {
  ownerId: string;
  activeConnections: Pick<
    Connection,
    "toolkitSlug" | "composioConnectedAccountId"
  >[];
}): Promise<{
  sessionId: string;
  mcpUrl: string;
  mcpHeaders: Record<string, string>;
}> {
  const composio = getComposioClient();
  const toolkits = Array.from(
    new Set(params.activeConnections.map((c) => c.toolkitSlug)),
  );

  const connectedAccounts: Record<string, string[]> = {};
  for (const conn of params.activeConnections) {
    if (!conn.composioConnectedAccountId) continue;
    const existing = connectedAccounts[conn.toolkitSlug] ?? [];
    existing.push(conn.composioConnectedAccountId);
    connectedAccounts[conn.toolkitSlug] = existing;
  }

  const session = await composio.create(params.ownerId, {
    toolkits,
    connectedAccounts:
      Object.keys(connectedAccounts).length > 0 ? connectedAccounts : undefined,
    manageConnections: false,
    mcp: true,
  });

  if (!session.mcp?.url) {
    throw new Error("Composio session did not return an MCP URL");
  }

  return {
    sessionId: session.sessionId,
    mcpUrl: session.mcp.url,
    mcpHeaders: session.mcp.headers ?? {},
  };
}
