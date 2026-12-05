"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  createConnectionRequest,
  deleteRemoteConnection,
  findActiveRemoteConnection,
  getIntegrationCatalog,
  syncUserConnections,
} from "./composio";
import {
  deleteConnectionForUser,
  getBotConnectionAccess,
  getConnectionAccountForUser,
  getUserConnections,
  setBotConnectionAccess,
} from "./data";
import {
  type ConnectedIntegration,
  connectionIdSchema,
  type IntegrationActionResult,
  type IntegrationCatalogItem,
  type StartConnectionResult,
  setBotConnectionAccessInputSchema,
  toolkitSlugSchema,
} from "./schema";

export type IntegrationCatalogResult =
  | { success: true; items: IntegrationCatalogItem[] }
  | { success: false; error: string };

export type IntegrationsOverviewResult =
  | { success: true; connections: ConnectedIntegration[] }
  | { success: false; error: string };

export async function getIntegrationsOverviewAction(): Promise<IntegrationsOverviewResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to manage your integrations." };
  }

  try {
    await syncUserConnections(userId);
  } catch (error) {
    console.error("Failed to sync Composio connections", error);
  }

  try {
    return { success: true, connections: await getUserConnections(userId) };
  } catch (error) {
    console.error("Failed to load integrations", error);
    return {
      success: false,
      error: "We couldn’t load your integrations. Please try again.",
    };
  }
}

export async function getIntegrationCatalogAction(): Promise<IntegrationCatalogResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to browse integrations." };
  }

  try {
    return { success: true, items: await getIntegrationCatalog() };
  } catch (error) {
    console.error("Failed to load the Composio catalog", error);
    return {
      success: false,
      error: "We couldn’t load the integration catalog. Please try again.",
    };
  }
}

export async function startConnection(
  toolkitSlug: string,
): Promise<StartConnectionResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to connect an app." };
  }

  const parsed = toolkitSlugSchema.safeParse(toolkitSlug);

  if (!parsed.success) {
    return { success: false, error: "Choose an available integration." };
  }

  try {
    const active = await findActiveRemoteConnection(userId, parsed.data);

    if (active) {
      return {
        success: false,
        error: "This app is already connected. Refresh the page to see it.",
      };
    }

    const callbackUrl = await getIntegrationCallbackUrl();

    if (!callbackUrl) {
      return {
        success: false,
        error: "We couldn’t open the connection flow. Please try again.",
      };
    }

    const request = await createConnectionRequest({
      userId,
      toolkitSlug: parsed.data,
      callbackUrl,
    });

    if (!request.redirectUrl) {
      return {
        success: false,
        error: "We couldn’t open the authorization page. Please try again.",
      };
    }

    return { success: true, redirectUrl: request.redirectUrl };
  } catch (error) {
    console.error("Failed to start a Composio connection", error);
    return {
      success: false,
      error: "We couldn’t start this connection. Please try again.",
    };
  }
}

export async function disconnectConnection(
  connectionId: string,
): Promise<IntegrationActionResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to disconnect an app." };
  }

  const parsed = connectionIdSchema.safeParse(connectionId);

  if (!parsed.success) {
    return { success: false, error: "This connection could not be found." };
  }

  const connection = await getConnectionAccountForUser(parsed.data, userId);

  if (!connection) {
    return { success: false, error: "This connection could not be found." };
  }

  try {
    await deleteRemoteConnection(connection.connectedAccountId);
  } catch (error) {
    console.error("Failed to delete a Composio connection", error);
    return {
      success: false,
      error: "We couldn’t disconnect this app. Please try again.",
    };
  }

  await deleteConnectionForUser(parsed.data, userId);

  revalidatePath("/dashboard/integrations");
  revalidatePath("/dashboard", "layout");

  return { success: true };
}

export async function getBotConnectionAccessAction(botId: string) {
  const { userId } = await auth();

  if (!userId) {
    return { success: false as const, error: "Sign in to manage this bot." };
  }

  try {
    await syncUserConnections(userId);
  } catch (error) {
    console.error("Failed to sync Composio connections", error);
  }

  const connections = await getBotConnectionAccess(botId, userId);

  if (!connections) {
    return { success: false as const, error: "This bot could not be found." };
  }

  return { success: true as const, connections };
}

export async function setBotConnectionAccessAction(
  input: unknown,
): Promise<IntegrationActionResult> {
  const { userId } = await auth();

  if (!userId) {
    return { success: false, error: "Sign in to manage this bot." };
  }

  const parsed = setBotConnectionAccessInputSchema.safeParse(input);

  if (!parsed.success) {
    return {
      success: false,
      error: "The app access request is invalid.",
    };
  }

  const result = await setBotConnectionAccess({
    ...parsed.data,
    userId,
  });

  if (result.success) {
    revalidatePath("/dashboard", "layout");
  }

  return result;
}

async function getIntegrationCallbackUrl(): Promise<string | null> {
  const headerStore = await headers();
  const host =
    headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? null;

  if (!host) {
    return null;
  }

  const forwardedProto = headerStore.get("x-forwarded-proto");
  const isLocal = host.startsWith("localhost") || host.startsWith("127.");
  const protocol = forwardedProto ?? (isLocal ? "http" : "https");

  return `${protocol}://${host}/dashboard/integrations`;
}
