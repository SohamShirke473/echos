import "server-only";

import { ComposioConnectedAccountNotFoundError } from "@composio/core";
import type { ConnectionStatus } from "@/db/schema";
import { composio } from "@/lib/composio";
import {
  deleteConnectionForUser,
  getUserConnections,
  upsertConnection,
} from "./data";
import type { IntegrationCatalogItem } from "./schema";

type RemoteConnection = Awaited<
  ReturnType<typeof composio.connectedAccounts.list>
>["items"][number];

function isPreferredConnection(
  candidate: RemoteConnection,
  current: RemoteConnection,
): boolean {
  const candidateActive = candidate.status === "ACTIVE";
  const currentActive = current.status === "ACTIVE";

  if (candidateActive !== currentActive) {
    return candidateActive;
  }

  return (
    new Date(candidate.updatedAt).getTime() >
    new Date(current.updatedAt).getTime()
  );
}

async function listAllRemoteConnections(
  userId: string,
): Promise<RemoteConnection[]> {
  const items: RemoteConnection[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | null | undefined;

  for (let page = 0; page < 100; page += 1) {
    const response = await composio.connectedAccounts.list({
      userIds: [userId],
      limit: 100,
      cursor: cursor ?? undefined,
      accountType: "PRIVATE",
    });

    items.push(...response.items);
    cursor = response.nextCursor;

    if (!cursor) {
      return items;
    }

    if (seenCursors.has(cursor)) {
      throw new Error("Composio repeated a cursor while listing connections.");
    }

    seenCursors.add(cursor);
  }

  throw new Error(
    "Composio connection listing exceeded 100 pages; refusing to reconcile a partial list.",
  );
}

async function fetchToolkitMetadata(slugs: string[]) {
  if (slugs.length === 0) {
    return new Map<
      string,
      Awaited<ReturnType<typeof composio.toolkits.getMany>>[number]
    >();
  }

  try {
    const toolkits = await composio.toolkits.getMany(slugs);
    return new Map(toolkits.map((toolkit) => [toolkit.slug, toolkit]));
  } catch (error) {
    console.error("Failed to load Composio toolkit metadata", error);
    return new Map<
      string,
      Awaited<ReturnType<typeof composio.toolkits.getMany>>[number]
    >();
  }
}

/**
 * Reconcile the local connection registry with Composio. Composio owns auth
 * state; the local copy gives bots stable ids and keeps chat runs off the
 * network for grant lookups.
 */
export async function syncUserConnections(userId: string): Promise<void> {
  const remoteConnections = await listAllRemoteConnections(userId);
  const selected = new Map<string, RemoteConnection>();

  for (const connection of remoteConnections) {
    const slug = connection.toolkit.slug;
    const current = selected.get(slug);

    if (!current || isPreferredConnection(connection, current)) {
      selected.set(slug, connection);
    }
  }

  const existing = await getUserConnections(userId);
  const existingBySlug = new Map(
    existing.map((connection) => [connection.toolkitSlug, connection]),
  );
  const metadata = await fetchToolkitMetadata([...selected.keys()]);

  for (const [slug, connection] of selected) {
    const toolkit = metadata.get(slug);
    const previous = existingBySlug.get(slug);

    await upsertConnection({
      userId,
      toolkitSlug: slug,
      toolkitName: toolkit?.name ?? previous?.toolkitName ?? slug,
      toolkitLogo: toolkit?.meta.logo ?? previous?.toolkitLogo ?? null,
      connectedAccountId: connection.id,
      authConfigId: connection.authConfig.id,
      status: connection.status as ConnectionStatus,
    });
  }

  for (const connection of existing) {
    if (!selected.has(connection.toolkitSlug)) {
      await deleteConnectionForUser(connection.id, userId);
    }
  }
}

export async function getIntegrationCatalog(): Promise<
  IntegrationCatalogItem[]
> {
  const toolkits = await composio.toolkits.get({
    limit: 100,
    sortBy: "usage",
  });

  return toolkits
    .filter((toolkit) => !toolkit.isLocalToolkit && toolkit.slug !== "composio")
    .map((toolkit) => ({
      slug: toolkit.slug,
      name: toolkit.name,
      description: toolkit.meta.description ?? null,
      logo: toolkit.meta.logo ?? null,
    }));
}

async function ensureAuthConfig(toolkitSlug: string): Promise<string> {
  const existing = await composio.authConfigs.list({
    toolkit: toolkitSlug,
    limit: 20,
  });
  const enabled = existing.items.filter(
    (authConfig) => authConfig.status === "ENABLED",
  );
  const preferred =
    enabled.find((authConfig) => authConfig.isComposioManaged) ?? enabled[0];

  if (preferred) {
    return preferred.id;
  }

  const created = await composio.authConfigs.create(toolkitSlug);
  return created.id;
}

export async function findActiveRemoteConnection(
  userId: string,
  toolkitSlug: string,
): Promise<RemoteConnection | null> {
  const response = await composio.connectedAccounts.list({
    userIds: [userId],
    toolkitSlugs: [toolkitSlug],
    statuses: ["ACTIVE"],
    limit: 1,
  });

  return response.items[0] ?? null;
}

export async function createConnectionRequest({
  userId,
  toolkitSlug,
  callbackUrl,
}: {
  userId: string;
  toolkitSlug: string;
  callbackUrl: string;
}): Promise<{ redirectUrl: string | null; connectedAccountId: string }> {
  const authConfigId = await ensureAuthConfig(toolkitSlug);
  const request = await composio.connectedAccounts.link(userId, authConfigId, {
    callbackUrl,
    allowMultiple: false,
  });
  const metadata = await fetchToolkitMetadata([toolkitSlug]);
  const toolkit = metadata.get(toolkitSlug);

  await upsertConnection({
    userId,
    toolkitSlug,
    toolkitName: toolkit?.name ?? toolkitSlug,
    toolkitLogo: toolkit?.meta.logo ?? null,
    connectedAccountId: request.id,
    authConfigId,
    status: (request.status ?? "INITIATED") as ConnectionStatus,
  });

  return {
    redirectUrl: request.redirectUrl ?? null,
    connectedAccountId: request.id,
  };
}

export async function deleteRemoteConnection(
  connectedAccountId: string,
): Promise<void> {
  try {
    await composio.connectedAccounts.delete(connectedAccountId);
  } catch (error) {
    if (isMissingConnectionError(error)) {
      return;
    }

    throw error;
  }
}

function isMissingConnectionError(error: unknown): boolean {
  if (error instanceof ComposioConnectedAccountNotFoundError) {
    return true;
  }

  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: unknown }).status === 404
  );
}
