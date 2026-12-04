import { eventType } from "inngest";
import { z } from "zod";

export const chatMessageSent = eventType("chat/message.sent", {
  schema: z.object({
    chatId: z.string().min(1),
    userId: z.string().min(1),
    assistantMessageId: z.string().min(1),
    message: z.unknown(),
  }),
});

export const chatCancelRequested = eventType("chat/cancel.requested", {
  schema: z.object({
    chatId: z.string().min(1),
    userId: z.string().min(1),
  }),
});
