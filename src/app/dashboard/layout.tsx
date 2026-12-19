import { Suspense } from "react";
import {
  Sidebar,
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getDmChannels } from "@/modules/chat";
import { WorkspaceHeader, WorkspaceSidebar } from "@/modules/dashboard";

async function DashboardSidebar() {
  const channels = await getDmChannels();
  return <WorkspaceSidebar channels={channels} />;
}

export default function DashboardLayout({
  children,
}: LayoutProps<"/dashboard">) {
  return (
    <TooltipProvider>
      <SidebarProvider>
        <Suspense fallback={<Sidebar collapsible="icon" />}>
          <DashboardSidebar />
        </Suspense>
        <SidebarInset className="h-svh overflow-hidden">
          <WorkspaceHeader />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
