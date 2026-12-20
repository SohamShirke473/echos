import "server-only";

import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  botConnections,
  bots,
  channels,
  connections,
  memories,
} from "@/db/schema";
import { requireUserId } from "@/lib/auth";
import type { SelectableBot } from "@/modules/chat";

export interface RecentChannelItem {
  id: string;
  type: "dm" | "group";
  name: string;
  subtitle: string;
  updatedAt: Date;
  bots: Array<{
    id: string;
    name: string;
    avatarSeed: string;
  }>;
}

export interface DashboardOverviewData {
  stats: {
    activeBots: number;
    groupChannels: number;
    memories: number;
    activeConnections: number;
  };
  memoryCountsByBot: Record<string, number>;
  connectionCountsByBot: Record<string, number>;
  recentChannels: RecentChannelItem[];
  availableBots: SelectableBot[];
}

export async function getDashboardOverview(): Promise<DashboardOverviewData> {
  const userId = await requireUserId();

  const [
    activeBotsList,
    groupCountRows,
    memoryCountRows,
    activeConnectionCountRows,
    memoriesByBotRows,
    connectionsByBotRows,
    recentDmRows,
    recentGroupRows,
  ] = await Promise.all([
    db
      .select({
        id: bots.id,
        name: bots.name,
        job: bots.job,
        avatarSeed: bots.avatarSeed,
      })
      .from(bots)
      .where(and(eq(bots.ownerId, userId), eq(bots.isArchived, false)))
      .orderBy(desc(bots.createdAt)),

    db
      .select({ value: count() })
      .from(channels)
      .where(and(eq(channels.ownerId, userId), eq(channels.type, "group"))),

    db
      .select({ value: count() })
      .from(memories)
      .where(eq(memories.ownerId, userId)),

    db
      .select({ value: count() })
      .from(connections)
      .where(
        and(eq(connections.ownerId, userId), eq(connections.status, "active")),
      ),

    db
      .select({
        botId: memories.botId,
        value: count(),
      })
      .from(memories)
      .where(eq(memories.ownerId, userId))
      .groupBy(memories.botId),

    db
      .select({
        botId: botConnections.botId,
        value: count(),
      })
      .from(botConnections)
      .innerJoin(connections, eq(botConnections.connectionId, connections.id))
      .where(
        and(eq(connections.ownerId, userId), eq(connections.status, "active")),
      )
      .groupBy(botConnections.botId),

    db
      .select({
        id: channels.id,
        updatedAt: channels.updatedAt,
        botId: bots.id,
        botName: bots.name,
        botJob: bots.job,
        botAvatarSeed: bots.avatarSeed,
      })
      .from(channels)
      .innerJoin(bots, eq(channels.defaultBotId, bots.id))
      .where(
        and(
          eq(channels.ownerId, userId),
          eq(channels.type, "dm"),
          eq(bots.isArchived, false),
        ),
      )
      .orderBy(desc(channels.updatedAt))
      .limit(4),

    db.query.channels.findMany({
      where: {
        ownerId: userId,
        type: "group",
      },
      orderBy: {
        updatedAt: "desc",
      },
      limit: 4,
      with: {
        bots: true,
      },
    }),
  ]);

  const memoryCountsByBot: Record<string, number> = {};
  for (const row of memoriesByBotRows) {
    memoryCountsByBot[row.botId] = row.value;
  }

  const connectionCountsByBot: Record<string, number> = {};
  for (const row of connectionsByBotRows) {
    connectionCountsByBot[row.botId] = row.value;
  }

  const dmItems: RecentChannelItem[] = recentDmRows.map((row) => ({
    id: row.id,
    type: "dm",
    name: row.botName,
    subtitle: row.botJob,
    updatedAt: row.updatedAt,
    bots: [
      {
        id: row.botId,
        name: row.botName,
        avatarSeed: row.botAvatarSeed,
      },
    ],
  }));

  const groupItems: RecentChannelItem[] = recentGroupRows.map((group) => {
    const activeMembers = group.bots
      .filter((b) => !b.isArchived)
      .map((b) => ({
        id: b.id,
        name: b.name,
        avatarSeed: b.avatarSeed,
      }));
    return {
      id: group.id,
      type: "group",
      name: group.name ?? "Untitled Group",
      subtitle: `${activeMembers.length} ${activeMembers.length === 1 ? "bot" : "bots"}`,
      updatedAt: group.updatedAt,
      bots: activeMembers,
    };
  });

  const recentChannels = [...dmItems, ...groupItems]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, 4);

  return {
    stats: {
      activeBots: activeBotsList.length,
      groupChannels: groupCountRows[0]?.value ?? 0,
      memories: memoryCountRows[0]?.value ?? 0,
      activeConnections: activeConnectionCountRows[0]?.value ?? 0,
    },
    memoryCountsByBot,
    connectionCountsByBot,
    recentChannels,
    availableBots: activeBotsList,
  };
}
