import { cookies } from "next/headers";
import { type ReactNode, Suspense } from "react";
import { DashboardSidebar } from "@/app/dashboard/_components/dashboard-sidebar";
import { QueryProvider } from "@/app/dashboard/_components/query-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

type DashboardShellProps = {
  children: ReactNode;
  defaultOpen: boolean;
};

function DashboardShell({ children, defaultOpen }: DashboardShellProps) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <DashboardSidebar />
      <SidebarInset className="min-h-svh">{children}</SidebarInset>
    </SidebarProvider>
  );
}

async function PersistedDashboardShell({ children }: { children: ReactNode }) {
  const sidebarState = (await cookies()).get("sidebar_state")?.value;

  return (
    <DashboardShell defaultOpen={sidebarState !== "false"}>
      {children}
    </DashboardShell>
  );
}

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <QueryProvider>
      <TooltipProvider>
        <Suspense
          fallback={<DashboardShell defaultOpen>{children}</DashboardShell>}
        >
          <PersistedDashboardShell>{children}</PersistedDashboardShell>
        </Suspense>
      </TooltipProvider>
    </QueryProvider>
  );
}
