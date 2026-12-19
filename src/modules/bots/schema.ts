import * as z from "zod";

export const createBotSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Min 2 characters")
    .max(80, "Max 80 characters"),
  job: z
    .string()
    .trim()
    .min(2, "Min 2 characters")
    .max(120, "Max 120 characters"),
  description: z.string().trim().max(400, "Max 400 characters"),
  systemPrompt: z
    .string()
    .trim()
    .min(10, "Min 10 characters")
    .max(8000, "Max 8000 characters"),
  avatarSeed: z.string().trim().min(1, "Required").max(100, "Max 100 chars"),
});

export const updateBotSchema = createBotSchema.partial();

export type CreateBotInput = z.infer<typeof createBotSchema>;
export type UpdateBotInput = z.infer<typeof updateBotSchema>;
