import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getChatById } from "@/features/chats/actions";
import { ChatHeader } from "@/features/chats/components/chat-header";

type ChatPageProps = {
  params: Promise<{ chatId: string }>;
};

export const metadata: Metadata = {
  title: "Chat | Echos",
};

async function ChatContent({ params }: ChatPageProps) {
  const { chatId } = await params;
  const chat = await getChatById(chatId);

  if (!chat) {
    notFound();
  }

  return (
    <section className="dashboard-canvas flex min-h-svh flex-1 flex-col">
      <ChatHeader chat={chat} />
      <div className="flex flex-1 items-center justify-center px-6 py-8">
        <p className="font-mono text-sm text-muted-foreground">{chat.id}</p>
      </div>
    </section>
  );
}

function ChatFallback() {
  return (
    <section className="dashboard-canvas flex min-h-svh flex-1 items-center justify-center px-6 py-8">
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
