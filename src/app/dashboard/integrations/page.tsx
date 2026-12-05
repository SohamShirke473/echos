import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type IntegrationsPageProps = {
  searchParams: Promise<{ status?: string | string[] }>;
};

export const metadata: Metadata = {
  title: "Integrations | Echos",
};

async function IntegrationsRedirect({
  searchParams,
}: IntegrationsPageProps): Promise<never> {
  const { userId } = await auth();

  if (!userId) {
    redirect("/sign-in");
  }

  const params = await searchParams;
  const status = Array.isArray(params.status)
    ? params.status[0]
    : params.status;
  const query = new URLSearchParams({ dialog: "integrations" });

  if (status === "success" || status === "failed") {
    query.set("integrationStatus", status);
  }

  redirect(`/dashboard?${query.toString()}`);
}

function IntegrationsRedirectFallback() {
  return (
    <section className="dashboard-canvas flex min-h-svh items-center justify-center px-4">
      <p className="text-sm text-muted-foreground">Opening integrations…</p>
    </section>
  );
}

export default function IntegrationsPage({
  searchParams,
}: IntegrationsPageProps) {
  return (
    <Suspense fallback={<IntegrationsRedirectFallback />}>
      <IntegrationsRedirect searchParams={searchParams} />
    </Suspense>
  );
}
