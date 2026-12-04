import { auth } from "@clerk/nextjs/server";
import { getChatWithBot } from "@/features/chats/data";
import { chatIdSchema } from "@/features/chats/schema";
import { chatRunChannel } from "@/inngest/channels";
import { inngest } from "@/inngest/client";
import { chatCancelRequested } from "@/inngest/events";

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return new Response("Unauthorized", { status: 401 });
  }

  let body: { chatId?: unknown; assistantMessageId?: unknown };

  try {
    body = await request.json();
  } catch {
    return new Response("Invalid request body", { status: 400 });
  }

  const parsedChatId = chatIdSchema.safeParse(body.chatId);

  if (!parsedChatId.success) {
    return new Response("Invalid chat id", { status: 400 });
  }

  const chat = await getChatWithBot(parsedChatId.data, userId);

  if (!chat) {
    return new Response("Chat not found", { status: 404 });
  }

  const assistantMessageId =
    typeof body.assistantMessageId === "string" &&
    body.assistantMessageId.length > 0
      ? body.assistantMessageId
      : undefined;

  await inngest.send(
    chatCancelRequested.create({
      chatId: chat.id,
      userId,
    }),
  );

  if (assistantMessageId) {
    try {
      await inngest.realtime.publish(
        chatRunChannel({ chatId: chat.id, messageId: assistantMessageId })
          .status,
        { type: "run.cancelled" },
      );
    } catch (error) {
      console.warn("Failed to publish chat cancellation status", error);
    }
  }

  return new Response(null, { status: 204 });
}
