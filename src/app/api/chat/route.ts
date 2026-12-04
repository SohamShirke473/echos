import { auth } from "@clerk/nextjs/server";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isTextUIPart,
  streamText,
  toUIMessageStream,
  type UIMessage,
  validateUIMessages,
} from "ai";
import { nanoid } from "nanoid";
import {
  type ChatWithBot,
  getChatWithBot,
  getMessagesByChatId,
  insertChatMessage,
  touchChat,
} from "@/features/chats/data";
import { chatIdSchema } from "@/features/chats/schema";
import { nvidiaModels } from "@/lib/ai";

export const maxDuration = 60;

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join(" ")
    .trim();
}

function buildInstructions(chat: ChatWithBot): string {
  return [
    `You are ${chat.bot.name}, a personal assistant bot in Echos.`,
    chat.bot.job ? `Your role: ${chat.bot.job}.` : "",
    chat.bot.instructions
      ? `Instructions from your owner:\n${chat.bot.instructions}`
      : "",
    chat.bot.memory ? `Things you remember:\n${chat.bot.memory}` : "",
    "You are in a private one-on-one chat with your owner. Stay in character, be warm and concise, and use Markdown when it makes the answer easier to read.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function POST(request: Request) {
  const { userId } = await auth();

  if (!userId) {
    return new Response("Unauthorized", { status: 401 });
  }

  let body: { chatId?: unknown; message?: unknown };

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

  let userMessage: UIMessage;

  try {
    [userMessage] = await validateUIMessages({
      messages: [body.message as UIMessage],
    });
  } catch {
    return new Response("Invalid message", { status: 400 });
  }

  if (userMessage.role !== "user" || !getMessageText(userMessage)) {
    return new Response("A user message is required", { status: 400 });
  }

  const previousMessages = await getMessagesByChatId(chat.id);
  const messages = [...previousMessages, userMessage];

  try {
    await insertChatMessage({
      chatId: chat.id,
      botId: chat.bot.id,
      userId,
      message: userMessage,
    });
    await touchChat({
      chatId: chat.id,
      userId,
      preview: getMessageText(userMessage),
    });
  } catch (error) {
    console.error("Failed to save user message", error);
    return new Response("Could not save message", { status: 500 });
  }

  const result = streamText({
    model: nvidiaModels.minimaxM31Flash,
    instructions: buildInstructions(chat),
    messages: await convertToModelMessages(messages),
  });

  result.consumeStream({
    onError: (error) => {
      console.error("Chat stream failed", error);
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: messages,
      generateMessageId: () => nanoid(),
      sendReasoning: true,
      onError: (error) => {
        console.error("Chat response failed", error);
        return "The bot couldn't respond. Please try again.";
      },
      onEnd: async ({ responseMessage }) => {
        try {
          await insertChatMessage({
            chatId: chat.id,
            botId: chat.bot.id,
            userId,
            message: responseMessage,
          });

          const preview = getMessageText(responseMessage);

          if (preview) {
            await touchChat({
              chatId: chat.id,
              userId,
              preview,
            });
          }
        } catch (error) {
          console.error("Failed to save assistant message", error);
        }
      },
    }),
  });
}
