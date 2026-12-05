import { z } from "zod";
import type { ConnectionStatus } from "@/db/schema";

export const toolkitSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9_]+$/, "Choose an available integration.");

export const connectionIdSchema = z.string().trim().min(1).max(64);
export const botIdSchema = z.string().trim().min(1).max(64);

export const setBotConnectionAccessInputSchema = z.object({
  botId: botIdSchema,
  connectionId: connectionIdSchema,
  enabled: z.boolean(),
});

export type SetBotConnectionAccessInput = z.infer<
  typeof setBotConnectionAccessInputSchema
>;

export type IntegrationActionResult =
  | { success: true }
  | { success: false; error: string };

export type StartConnectionResult =
  | { success: true; redirectUrl: string }
  | { success: false; error: string };

export type IntegrationCallbackStatus = "success" | "failed";

export type IntegrationCatalogItem = {
  slug: string;
  name: string;
  description: string | null;
  logo: string | null;
};

export type ConnectedIntegration = {
  id: string;
  toolkitSlug: string;
  toolkitName: string;
  toolkitLogo: string | null;
  status: ConnectionStatus;
};

export type BotConnectionAccess = ConnectedIntegration & {
  enabled: boolean;
};

export type ActiveBotConnection = {
  toolkitSlug: string;
  toolkitName: string;
  connectedAccountId: string;
};
