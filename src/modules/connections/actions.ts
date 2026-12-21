"use server";

import { and, desc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import * as z from "zod";
import { db } from "@/db";
import { botConnections, type Connection, connections } from "@/db/schema";
import type { ActionResult } from "@/lib/action-result";
import { requireUserId } from "@/lib/auth";
import {
  type CatalogToolkit,
  disconnectWorkspaceConnection,
  initiateToolkitConnection,
  listCatalogToolkits,
  syncWorkspaceConnections,
} from "./composio";
import {
  COMPOSIO_OAUTH_STATE_COOKIE,
  createOAuthState,
  resolveCallbackOrigin,
} from "./oauth";
import {
  type StartConnectionInput,
  setBotConnectionsSchema,
  startConnectionSchema,
} from "./schema";

const uuidSchema = z.uuid("Invalid ID");

export async function getWorkspaceConnections(options?: {
  sync?: boolean;
}): Promise<Connection[]> {
  const userId = await requireUserId();

  if (options?.sync) {
    try {
      return await syncWorkspaceConnections(userId);
    } catch (error) {
      console.error("Failed to sync Composio connections:", error);
    }
  }

  return db
    .select()
    .from(connections)
    .where(eq(connections.ownerId, userId))
    .orderBy(desc(connections.updatedAt));
}

export async function refreshWorkspaceConnections(): Promise<
  ActionResult<Connection[]>
> {
  try {
    const userId = await requireUserId();
    const synced = await syncWorkspaceConnections(userId);
    revalidatePath("/dashboard", "layout");
    return { success: true, data: synced };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to refresh connections",
    };
  }
}

export async function browseToolkits(
  search?: string,
): Promise<ActionResult<CatalogToolkit[]>> {
  try {
    await requireUserId();
    const toolkits = await listCatalogToolkits(search);
    return { success: true, data: toolkits };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to load Composio apps",
    };
  }
}

export async function startConnection(
  input: StartConnectionInput,
): Promise<
  ActionResult<{ connection: Connection; redirectUrl: string | null }>
> {
  try {
    const userId = await requireUserId();
    const parsed = startConnectionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid connection request",
      };
    }

    const origin = await resolveCallbackOrigin();
    const { state, cookieValue } = createOAuthState(userId);
    const cookieStore = await cookies();
    cookieStore.set(COMPOSIO_OAUTH_STATE_COOKIE, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/connections/callback",
      maxAge: 600,
    });
    const callbackUrl = `${origin}/api/connections/callback?state=${encodeURIComponent(state)}`;

    const result = await initiateToolkitConnection({
      ownerId: userId,
      toolkitSlug: parsed.data.toolkitSlug,
      displayName: parsed.data.displayName,
      logoUrl: parsed.data.logoUrl ?? null,
      callbackUrl,
    });

    revalidatePath("/dashboard", "layout");
    return { success: true, data: result };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to initiate connection",
    };
  }
}

export async function disconnectConnection(
  connectionId: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await requireUserId();
    const parsedId = uuidSchema.safeParse(connectionId);
    if (!parsedId.success) {
      return { success: false, error: "Invalid connection ID" };
    }

    const removed = await disconnectWorkspaceConnection(userId, parsedId.data);
    if (!removed) {
      return { success: false, error: "Connection not found" };
    }

    revalidatePath("/dashboard", "layout");
    return { success: true, data: { id: parsedId.data } };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to disconnect account",
    };
  }
}

export async function getBotConnectionsState(botId: string): Promise<
  ActionResult<{
    workspaceConnections: Connection[];
    assignedConnectionIds: string[];
  }>
> {
  try {
    const userId = await requireUserId();
    const parsedBotId = uuidSchema.safeParse(botId);
    if (!parsedBotId.success) {
      return { success: false, error: "Invalid bot ID" };
    }

    const bot = await db.query.bots.findFirst({
      where: { id: parsedBotId.data, ownerId: userId },
      columns: { id: true },
    });

    if (!bot) {
      return { success: false, error: "Bot not found" };
    }

    const [workspaceConnections, assignedRows] = await Promise.all([
      db
        .select()
        .from(connections)
        .where(
          and(
            eq(connections.ownerId, userId),
            eq(connections.status, "active"),
          ),
        )
        .orderBy(desc(connections.updatedAt)),
      db
        .select({ connectionId: botConnections.connectionId })
        .from(botConnections)
        .where(eq(botConnections.botId, parsedBotId.data)),
    ]);

    return {
      success: true,
      data: {
        workspaceConnections,
        assignedConnectionIds: assignedRows.map((row) => row.connectionId),
      },
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to load bot connections",
    };
  }
}

export async function setBotConnections(
  botId: string,
  connectionIds: string[],
): Promise<ActionResult<{ connectionIds: string[] }>> {
  try {
    const userId = await requireUserId();
    const parsed = setBotConnectionsSchema.safeParse({ botId, connectionIds });
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Invalid bot connections",
      };
    }

    const bot = await db.query.bots.findFirst({
      where: { id: parsed.data.botId, ownerId: userId },
      columns: { id: true },
    });

    if (!bot) {
      return { success: false, error: "Bot not found" };
    }

    const uniqueIds = Array.from(new Set(parsed.data.connectionIds));
    let validIds: string[] = [];

    if (uniqueIds.length > 0) {
      const ownedConnections = await db
        .select({ id: connections.id })
        .from(connections)
        .where(
          and(
            eq(connections.ownerId, userId),
            inArray(connections.id, uniqueIds),
          ),
        );
      validIds = ownedConnections.map((row) => row.id);
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(botConnections)
        .where(eq(botConnections.botId, parsed.data.botId));

      if (validIds.length > 0) {
        await tx.insert(botConnections).values(
          validIds.map((connectionId) => ({
            botId: parsed.data.botId,
            connectionId,
          })),
        );
      }
    });

    revalidatePath("/dashboard", "layout");
    return { success: true, data: { connectionIds: validIds } };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to update bot connections",
    };
  }
}
