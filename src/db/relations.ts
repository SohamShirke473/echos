import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

export const relations = defineRelations(schema, (r) => ({
  bots: {
    defaultChannels: r.many.channels({
      from: r.bots.id,
      to: r.channels.defaultBotId,
    }),
    channelBots: r.many.channelBots({
      from: r.bots.id,
      to: r.channelBots.botId,
    }),
    channels: r.many.channels({
      from: r.bots.id.through(r.channelBots.botId),
      to: r.channels.id.through(r.channelBots.channelId),
    }),
    messages: r.many.messages({
      from: r.bots.id,
      to: r.messages.senderBotId,
    }),
    memories: r.many.memories({
      from: r.bots.id,
      to: r.memories.botId,
    }),
    botConnections: r.many.botConnections({
      from: r.bots.id,
      to: r.botConnections.botId,
    }),
    connections: r.many.connections({
      from: r.bots.id.through(r.botConnections.botId),
      to: r.connections.id.through(r.botConnections.connectionId),
    }),
  },
  channels: {
    defaultBot: r.one.bots({
      from: r.channels.defaultBotId,
      to: r.bots.id,
    }),
    channelBots: r.many.channelBots({
      from: r.channels.id,
      to: r.channelBots.channelId,
    }),
    bots: r.many.bots({
      from: r.channels.id.through(r.channelBots.channelId),
      to: r.bots.id.through(r.channelBots.botId),
    }),
    messages: r.many.messages({
      from: r.channels.id,
      to: r.messages.channelId,
    }),
    sessions: r.many.chatSessions({
      from: r.channels.id,
      to: r.chatSessions.channelId,
    }),
    memories: r.many.memories({
      from: r.channels.id,
      to: r.memories.sourceChannelId,
    }),
  },
  chatSessions: {
    channel: r.one.channels({
      from: r.chatSessions.channelId,
      to: r.channels.id,
    }),
    messages: r.many.messages({
      from: r.chatSessions.id,
      to: r.messages.sessionId,
    }),
  },
  channelBots: {
    channel: r.one.channels({
      from: r.channelBots.channelId,
      to: r.channels.id,
    }),
    bot: r.one.bots({
      from: r.channelBots.botId,
      to: r.bots.id,
    }),
  },
  messages: {
    channel: r.one.channels({
      from: r.messages.channelId,
      to: r.channels.id,
    }),
    session: r.one.chatSessions({
      from: r.messages.sessionId,
      to: r.chatSessions.id,
    }),
    senderBot: r.one.bots({
      from: r.messages.senderBotId,
      to: r.bots.id,
    }),
    memories: r.many.memories({
      from: r.messages.id,
      to: r.memories.sourceMessageId,
    }),
  },
  memories: {
    bot: r.one.bots({
      from: r.memories.botId,
      to: r.bots.id,
    }),
    sourceChannel: r.one.channels({
      from: r.memories.sourceChannelId,
      to: r.channels.id,
    }),
    sourceMessage: r.one.messages({
      from: r.memories.sourceMessageId,
      to: r.messages.id,
    }),
  },
  connections: {
    botConnections: r.many.botConnections({
      from: r.connections.id,
      to: r.botConnections.connectionId,
    }),
    bots: r.many.bots({
      from: r.connections.id.through(r.botConnections.connectionId),
      to: r.bots.id.through(r.botConnections.botId),
    }),
  },
  botConnections: {
    bot: r.one.bots({
      from: r.botConnections.botId,
      to: r.bots.id,
    }),
    connection: r.one.connections({
      from: r.botConnections.connectionId,
      to: r.connections.id,
    }),
  },
}));
