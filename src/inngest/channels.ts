import type { UIMessageChunk } from "ai";
import { realtime, staticSchema } from "inngest";

export type ChatRunStatus = {
  type: "run.started" | "run.completed" | "run.failed" | "run.cancelled";
  error?: string;
};

export const chatRunChannel = realtime.channel({
  name: ({ chatId, messageId }: { chatId: string; messageId: string }) =>
    `chat:${chatId}:${messageId}`,
  topics: {
    chunk: {
      schema: staticSchema<{ chunk: UIMessageChunk }>(),
    },
    status: {
      schema: staticSchema<ChatRunStatus>(),
    },
  },
});
