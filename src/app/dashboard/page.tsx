import { auth, currentUser } from "@clerk/nextjs/server";
import { Suspense } from "react";

async function DashboardContent() {
  await auth.protect();
  const user = await currentUser();

  return (
    <p className="text-sm text-muted-foreground">
      Welcome back
      {user?.firstName
        ? `, ${user.firstName}`
        : user?.primaryEmailAddress?.emailAddress
          ? `, ${user.primaryEmailAddress.emailAddress}`
          : ""}
      . You are signed in.
    </p>
  );
}

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <Suspense>
        <DashboardContent />
      </Suspense>
    </main>
  );
}
