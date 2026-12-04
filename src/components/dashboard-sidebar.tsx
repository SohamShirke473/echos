import { UserButton } from "@clerk/nextjs";
import { formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { Suspense } from "react";
import { getSidebarChats } from "@/actions/bot";
import { ChatSearchDialog } from "@/components/chat-search-dialog";
import { ChatAvatar } from "@/components/chatAvatar";
import { SidebarCreateMenu } from "@/components/sidebar-create-menu";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { getBotAvatarSeed } from "@/lib/bot-avatars";

async function SidebarChats() {
  const chats = await getSidebarChats();

  return (
    <>
      <ChatSearchDialog chats={chats} />
      {chats.length > 0 && (
        <SidebarGroup>
          <SidebarGroupLabel>Chats</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {chats.map((chat) => (
                <SidebarMenuItem key={chat.id}>
                  <SidebarMenuButton
                    render={<Link href={`/dashboard/chats/${chat.id}`} />}
                    size="lg"
                    className="h-12 gap-3"
                  >
                    <ChatAvatar
                      seed={getBotAvatarSeed(chat.botAvatar)}
                      className="size-8"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {chat.name}
                    </span>
                    <time
                      dateTime={chat.lastMessageAt.toISOString()}
                      className="shrink-0 text-xs font-normal text-sidebar-foreground/60"
                    >
                      {formatDistanceToNowStrict(chat.lastMessageAt)}
                    </time>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
    </>
  );
}

function SidebarChatsFallback() {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Chats</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {[0, 1, 2].map((index) => (
            <SidebarMenuItem key={index}>
              <div className="flex h-12 items-center gap-2 px-2">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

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
      <SidebarContent>
        <Suspense fallback={<SidebarChatsFallback />}>
          <SidebarChats />
        </Suspense>
      </SidebarContent>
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
