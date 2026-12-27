import type { UIMessage } from "ai";

export interface ChatMessageMetadata {
  senderBotId?: string | null;
}

export type ChatUIMessage = UIMessage<ChatMessageMetadata>;

export interface ChatBotSummary {
  id: string;
  name: string;
  job: string;
  description: string | null;
  systemPrompt: string;
  avatarSeed: string;
}

export interface DmChannelItem {
  id: string;
  updatedAt: Date;
  bot: {
    id: string;
    name: string;
    job: string;
    avatarSeed: string;
  };
}

export interface GroupChannelItem {
  id: string;
  name: string;
  updatedAt: Date;
  bots: Array<{
    id: string;
    name: string;
    job: string;
    avatarSeed: string;
  }>;
}

export interface SidebarData {
  dms: DmChannelItem[];
  groups: GroupChannelItem[];
  availableBots: Array<{
    id: string;
    name: string;
    job: string;
    avatarSeed: string;
  }>;
}

export interface ChatSessionSummary {
  id: string;
  title: string | null;
  hasSummary: boolean;
  lastInputTokens: number;
  updatedAt: Date;
}

export interface ChatChannelData {
  id: string;
  type: "dm" | "group";
  name: string | null;
  defaultBotId: string | null;
  activeSessionId: string | null;
  sessions: ChatSessionSummary[];
  hasOlderMessages: boolean;
  hasCompactedSummary: boolean;
  bot: ChatBotSummary | null;
  bots: ChatBotSummary[];
  /** Lookup map including bots that previously sent messages even if removed from the group */
  botLookup: Record<string, ChatBotSummary>;
  availableBots: Array<{
    id: string;
    name: string;
    job: string;
    avatarSeed: string;
  }>;
  messages: ChatUIMessage[];
}
