import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import { BotDialog } from "@/features/bots/components/bot-dialog";
import { IntegrationsRouteDialog } from "@/features/integrations/components/integrations-route-dialog";
import type { IntegrationCallbackStatus } from "@/features/integrations/schema";

export const metadata: Metadata = {
  title: "Dashboard | Echos",
};

type DashboardPageProps = {
  searchParams: Promise<{
    dialog?: string | string[];
    integrationStatus?: string | string[];
  }>;
};

async function RefreshingChatAvatar() {
  await connection();

  return <BotAvatarImage seed={randomUUID()} className="size-12 rounded-lg" />;
}

function DashboardHome() {
  return (
    <section className="dashboard-canvas flex min-h-svh flex-1 items-center justify-center px-6 py-8">
      <Empty className="gap-4 px-0 py-0">
        <EmptyHeader className="max-w-lg gap-3">
          <EmptyMedia className="mb-0">
            <div className="dashboard-avatar-tile flex size-20 items-center justify-center rounded-2xl bg-card">
              <Suspense
                fallback={
                  <BotAvatarImage
                    seed="dashboard-avatar"
                    className="size-12 rounded-lg"
                  />
                }
              >
                <RefreshingChatAvatar />
              </Suspense>
            </div>
          </EmptyMedia>
          <EmptyTitle
            role="heading"
            aria-level={1}
            className="text-[1.75rem] leading-9 font-semibold tracking-tight"
          >
            Meet your first bot
          </EmptyTitle>
          <EmptyDescription className="max-w-md text-base leading-relaxed">
            Every bot gets its own personality, memory, and face. Spin one up
            and start the conversation.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="max-w-none">
          <BotDialog />
        </EmptyContent>
      </Empty>
    </section>
  );
}

async function DashboardContent({ searchParams }: DashboardPageProps) {
  const params = await searchParams;
  const dialog = Array.isArray(params.dialog)
    ? params.dialog[0]
    : params.dialog;
  const statusParam = Array.isArray(params.integrationStatus)
    ? params.integrationStatus[0]
    : params.integrationStatus;
  const status: IntegrationCallbackStatus | undefined =
    statusParam === "success" || statusParam === "failed"
      ? statusParam
      : undefined;

  return (
    <>
      <DashboardHome />
      {dialog === "integrations" && <IntegrationsRouteDialog status={status} />}
    </>
  );
}

export default function DashboardPage({ searchParams }: DashboardPageProps) {
  return (
    <Suspense fallback={<DashboardHome />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
