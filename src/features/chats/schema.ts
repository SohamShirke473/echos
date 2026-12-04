import { z } from "zod";

export const chatIdSchema = z.string().min(1);
