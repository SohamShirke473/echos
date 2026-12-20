import type { Bot } from "@/db/schema";

export type BotWithDmChannel = Bot & {
  dmChannelId: string | null;
};
