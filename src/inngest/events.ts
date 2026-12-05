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

export const sandboxToolRequested = eventType("sandbox/tool.requested", {
  schema: z.object({
    chatId: z.string().min(1),
    userId: z.string().min(1),
    botId: z.string().min(1),
    assistantMessageId: z.string().min(1),
    toolCallId: z.string().min(1).max(200),
    operation: z.enum([
      "prepare",
      "run_command",
      "read_file",
      "write_file",
      "list_files",
      "click",
      "move_mouse",
      "scroll",
      "type_text",
      "press_key",
      "view_screen",
      "capture_screenshot",
      "publish_file",
    ]),
    input: z.record(z.string(), z.unknown()),
  }),
});

export const chatCancelRequested = eventType("chat/cancel.requested", {
  schema: z.object({
    chatId: z.string().min(1),
    userId: z.string().min(1),
  }),
});
