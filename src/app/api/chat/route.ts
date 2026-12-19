import { google } from "@ai-sdk/google";
import { auth } from "@clerk/nextjs/server";
import {
  convertToModelMessages,
  createIdGenerator,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { eq, sql } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { channels, messages } from "@/db/schema";
import "@/env";

export const maxDuration = 60;

const DEFAULT_MODEL = "gemini-3.1-flash-lite";

const channelIdSchema = z.uuid();

const chatRequestSchema = z.object({
  id: z.string().optional(),
  channelId: z.string().optional(),
  messages: z.array(z.custom<UIMessage>()).min(1),
});

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid chat request" }, { status: 400 });
  }

  const rawChannelId = parsed.data.channelId ?? parsed.data.id;
  const parsedChannelId = channelIdSchema.safeParse(rawChannelId);
  if (!parsedChannelId.success) {
    return Response.json({ error: "Invalid channel ID" }, { status: 400 });
  }

  const channel = await db.query.channels.findFirst({
    where: {
      id: parsedChannelId.data,
      ownerId: userId,
    },
    with: {
      defaultBot: true,
    },
  });

  if (!channel || !channel.defaultBot || channel.defaultBot.isArchived) {
    return Response.json({ error: "Channel not found" }, { status: 404 });
  }

  const bot = channel.defaultBot;
  const incomingMessages = parsed.data.messages;
  const latestMessage = incomingMessages.at(-1);

  if (latestMessage && latestMessage.role === "user") {
    await db.transaction(async (tx) => {
      const existing = await tx.query.messages.findFirst({
        where: { id: latestMessage.id },
        columns: { id: true },
      });

      if (!existing) {
        const [posRow] = await tx
          .select({
            maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
          })
          .from(messages)
          .where(eq(messages.channelId, channel.id));

        const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

        await tx
          .insert(messages)
          .values({
            id: latestMessage.id,
            channelId: channel.id,
            position: nextPosition,
            role: "user",
            senderUserId: userId,
            senderBotId: null,
            parts: latestMessage.parts,
            mentionedBotIds: [],
            metadata: latestMessage.metadata ?? null,
          })
          .onConflictDoNothing();

        await tx
          .update(channels)
          .set({ updatedAt: new Date() })
          .where(eq(channels.id, channel.id));
      }
    });
  }

  const modelMessages = await convertToModelMessages(incomingMessages);

  const result = streamText({
    model: google(DEFAULT_MODEL),
    instructions: bot.systemPrompt,
    messages: modelMessages,
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: incomingMessages,
      generateMessageId: createIdGenerator({
        prefix: "msg",
        size: 16,
      }),
      onEnd: async ({ responseMessage }) => {
        if (!responseMessage || responseMessage.parts.length === 0) {
          return;
        }

        await db.transaction(async (tx) => {
          const [posRow] = await tx
            .select({
              maxPos: sql<number>`coalesce(max(${messages.position}), -1)`,
            })
            .from(messages)
            .where(eq(messages.channelId, channel.id));

          const nextPosition = Number(posRow?.maxPos ?? -1) + 1;

          await tx
            .insert(messages)
            .values({
              id: responseMessage.id,
              channelId: channel.id,
              position: nextPosition,
              role: responseMessage.role,
              senderUserId: null,
              senderBotId: bot.id,
              parts: responseMessage.parts,
              mentionedBotIds: [],
              metadata: responseMessage.metadata ?? null,
            })
            .onConflictDoUpdate({
              target: messages.id,
              set: {
                parts: responseMessage.parts,
                metadata: responseMessage.metadata ?? null,
              },
            });

          await tx
            .update(channels)
            .set({ updatedAt: new Date() })
            .where(eq(channels.id, channel.id));
        });
      },
    }),
  });
}
