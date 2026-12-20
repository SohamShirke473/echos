import type { MemoryCategory } from "./constants";

export interface MemoryItem {
  id: string;
  botId: string;
  sourceChannelId: string | null;
  sourceMessageId: string | null;
  content: string;
  category: MemoryCategory;
  isEmbedded: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SearchedMemoryItem {
  id: string;
  content: string;
  category: MemoryCategory;
  distance: number;
  updatedAt: Date;
}
