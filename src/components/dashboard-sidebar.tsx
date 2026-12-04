import { UserButton } from "@clerk/nextjs";
import { ChatAvatar } from "@/components/chatAvatar";
import { SidebarCreateMenu } from "@/components/sidebar-create-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";

export function DashboardSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="h-14 flex-row items-center justify-between gap-2 px-5">
        <div className="flex items-center gap-2">
          <ChatAvatar seed="echoes" className="size-8" />
          <span className="text-lg font-semibold tracking-tight">Echos</span>
        </div>
        <SidebarCreateMenu />
      </SidebarHeader>
      <SidebarContent />
      <SidebarFooter className="flex-row items-center gap-1">
        <UserButton
          showName
          appearance={{
            elements: {
              rootBox: "min-w-0 flex-1",
              userButtonTrigger:
                "h-8 w-full justify-start rounded-md px-2 text-left text-sm font-normal text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden",
              userButtonBox: {
                width: "100%",
                alignItems: "center",
                justifyContent: "flex-start",
                gap: "0.5rem",
              },
              userButtonAvatarBox: {
                order: 1,
                width: "1.5rem",
                height: "1.5rem",
              },
              userButtonOuterIdentifier: {
                order: 2,
                minWidth: 0,
                overflow: "hidden",
                paddingInlineStart: 0,
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                fontSize: "0.875rem",
                lineHeight: "1.25rem",
                fontWeight: 400,
                color: "var(--sidebar-foreground)",
              },
            },
          }}
        />
        <ThemeToggle />
      </SidebarFooter>
    </Sidebar>
  );
}
