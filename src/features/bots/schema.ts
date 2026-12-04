import { z } from "zod";
import { isBotAvatarId } from "@/features/bots/avatar";

export const botFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Give your bot a name.")
    .max(60, "Names can be up to 60 characters."),
  job: z
    .string()
    .trim()
    .min(1, "Describe what this bot does.")
    .max(120, "Jobs can be up to 120 characters."),
  avatar: z.number().int().refine(isBotAvatarId, "Choose an available avatar."),
  instructions: z
    .string()
    .trim()
    .max(2000, "Instructions can be up to 2,000 characters.")
    .optional(),
});

export type BotFormInput = z.input<typeof botFormSchema>;
export type BotFormValues = z.output<typeof botFormSchema>;
