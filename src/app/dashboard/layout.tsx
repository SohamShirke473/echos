import { Suspense } from "react";
import {
  Sidebar,
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getSidebarData } from "@/modules/chat/queries";
import { WorkspaceHeader, WorkspaceSidebar } from "@/modules/dashboard";

async function DashboardSidebar() {
  const { dms, groups, availableBots } = await getSidebarData();
  return (
    <WorkspaceSidebar
      channels={dms}
      groups={groups}
      availableBots={availableBots}
    />
  );
}

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <Suspense fallback={<Sidebar variant="inset" collapsible="icon" />}>
          <DashboardSidebar />
        </Suspense>
        <SidebarInset className="h-svh overflow-hidden md:h-[calc(100svh-1rem)] md:border md:border-border/60">
          <WorkspaceHeader />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
