import * as z from "zod";

export const startConnectionSchema = z.object({
  toolkitSlug: z.string().trim().min(1, "Toolkit slug is required").max(120),
  displayName: z.string().trim().min(1, "Display name is required").max(120),
  logoUrl: z.string().trim().url().nullable().optional(),
});

export type StartConnectionInput = z.infer<typeof startConnectionSchema>;

export const setBotConnectionsSchema = z.object({
  botId: z.uuid("Invalid bot ID"),
  connectionIds: z.array(z.uuid("Invalid connection ID")),
});

export type SetBotConnectionsInput = z.infer<typeof setBotConnectionsSchema>;
