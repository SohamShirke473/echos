import * as z from "zod";

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Min 2 characters")
    .max(80, "Max 80 characters"),
  botIds: z
    .array(z.uuid("Invalid bot ID"))
    .min(2, "Select at least 2 bots for a group"),
  defaultBotId: z.uuid("Invalid default bot ID").nullable(),
});

export const updateGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Min 2 characters")
    .max(80, "Max 80 characters"),
  botIds: z
    .array(z.uuid("Invalid bot ID"))
    .min(1, "Keep at least 1 bot in the group"),
  defaultBotId: z.uuid("Invalid default bot ID").nullable(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
