import { UserButton } from "@clerk/nextjs";
import { formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { Suspense } from "react";
import { getSidebarChats } from "@/actions/bot";
import { BrandLogo } from "@/components/brand-logo";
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
  SidebarRail,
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
                    tooltip={chat.name}
                    className="h-12 gap-3"
                  >
                    <ChatAvatar
                      seed={getBotAvatarSeed(chat.botAvatar)}
                      className="size-8"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium group-data-[collapsible=icon]:hidden">
                      {chat.name}
                    </span>
                    <time
                      dateTime={chat.lastMessageAt.toISOString()}
                      className="shrink-0 text-xs font-normal text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden"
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
              <div className="flex h-12 items-center gap-2 px-2 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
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
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-14 flex-row items-center justify-between gap-2 px-5 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-2 group-data-[collapsible=icon]:px-2">
        <div className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center">
          <BrandLogo alt="Echos" />
          <span
            aria-hidden="true"
            className="text-lg font-semibold tracking-tight group-data-[collapsible=icon]:hidden"
          >
            Echos
          </span>
        </div>
        <SidebarCreateMenu />
      </SidebarHeader>
      <SidebarContent>
        <Suspense fallback={<SidebarChatsFallback />}>
          <SidebarChats />
        </Suspense>
      </SidebarContent>
      <SidebarFooter className="flex-row items-center gap-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2">
        <UserButton
          showName
          appearance={{
            elements: {
              rootBox:
                "min-w-0 flex-1 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:flex-none",
              userButtonTrigger:
                "h-8 w-full justify-start rounded-md px-2 text-left text-sm font-normal text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-hidden group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0",
              userButtonBox:
                "flex w-full items-center justify-start gap-2 group-data-[collapsible=icon]:justify-center",
              userButtonAvatarBox: {
                order: 1,
                width: "1.5rem",
                height: "1.5rem",
              },
              userButtonOuterIdentifier:
                "order-2 min-w-0 truncate p-0 text-sm leading-5 font-normal text-sidebar-foreground group-data-[collapsible=icon]:hidden",
            },
          }}
        />
        <ThemeToggle />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
