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
    senderBot: r.one.bots({
      from: r.messages.senderBotId,
      to: r.bots.id,
    }),
  },
}));
