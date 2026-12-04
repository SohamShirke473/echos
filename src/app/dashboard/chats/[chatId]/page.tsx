import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getChatThread } from "@/features/chats/actions";
import { Chat } from "@/features/chats/components/chat";
import { ChatHeader } from "@/features/chats/components/chat-header";

type ChatPageProps = {
  params: Promise<{ chatId: string }>;
};

export const metadata: Metadata = {
  title: "Chat | Echos",
};

async function ChatContent({ params }: ChatPageProps) {
  const { chatId } = await params;
  const thread = await getChatThread(chatId);

  if (!thread) {
    notFound();
  }

  return (
    <section className="dashboard-canvas flex h-svh min-h-0 flex-1 flex-col overflow-hidden">
      <ChatHeader chat={thread.chat} />
      <Chat chat={thread.chat} initialMessages={thread.messages} />
    </section>
  );
}

function ChatFallback() {
  return (
    <section className="dashboard-canvas flex h-svh min-h-0 flex-1 items-center justify-center px-6 py-8">
      <p aria-live="polite" className="text-sm text-muted-foreground">
        Loading chat…
      </p>
    </section>
  );
}

export default function ChatPage({ params }: ChatPageProps) {
  return (
    <Suspense fallback={<ChatFallback />}>
      <ChatContent params={params} />
    </Suspense>
  );
}
