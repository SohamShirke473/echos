import { auth } from "@clerk/nextjs/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ChatView } from "@/modules/chat";
import { getChatByChannelId } from "@/modules/chat/queries";

async function ChatPageContent({
  params,
}: {
  params: Promise<{ channelId: string }>;
}) {
  const { channelId } = await params;
  await auth.protect();
  const channel = await getChatByChannelId(channelId);

  if (!channel) {
    notFound();
  }

  return <ChatView channel={channel} />;
}

function ChatPageSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-3 border-b border-border/60 px-6 py-3">
        <Skeleton className="size-9 rounded-xl" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-32 rounded-md" />
          <Skeleton className="h-3 w-24 rounded-md" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
        <Skeleton className="h-12 w-2/3 self-end rounded-3xl" />
        <Skeleton className="h-24 w-3/4 rounded-3xl" />
      </div>
    </div>
  );
}

export default function ChatPage({
  params,
}: PageProps<"/dashboard/chat/[channelId]">) {
  return (
    <Suspense fallback={<ChatPageSkeleton />}>
      <ChatPageContent params={params} />
    </Suspense>
  );
}
