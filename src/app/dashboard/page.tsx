import { auth } from "@clerk/nextjs/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { generateAvatarSeed } from "@/modules/bots";
import { getBots } from "@/modules/bots/server";
import { WorkspaceOverview } from "@/modules/dashboard";
import { getDashboardOverview } from "@/modules/dashboard/server";

async function DashboardWorkspace() {
  await auth.protect();
  const [bots, overview] = await Promise.all([
    getBots({ includeArchived: true }),
    getDashboardOverview(),
  ]);

  return (
    <WorkspaceOverview
      bots={bots}
      overview={overview}
      emptyAvatarSeed={generateAvatarSeed()}
    />
  );
}

function DashboardWorkspaceSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-10 px-6 py-10 sm:px-10 sm:py-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-2.5">
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-4 w-64 rounded-md" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="h-8 w-22 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <main className="flex flex-1 flex-col">
      <Suspense fallback={<DashboardWorkspaceSkeleton />}>
        <DashboardWorkspace />
      </Suspense>
    </main>
  );
}
