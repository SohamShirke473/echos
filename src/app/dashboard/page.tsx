import { auth } from "@clerk/nextjs/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { BotList, generateAvatarSeed, getBots } from "@/modules/bots";

async function DashboardBots() {
  await auth.protect();
  const bots = await getBots();

  return <BotList bots={bots} emptyAvatarSeed={generateAvatarSeed()} />;
}

function DashboardBotsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12 sm:px-10">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-40 rounded-xl" />
        <Skeleton className="h-4 w-24 rounded-lg" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<DashboardBotsSkeleton />}>
        <DashboardBots />
      </Suspense>
    </main>
  );
}
