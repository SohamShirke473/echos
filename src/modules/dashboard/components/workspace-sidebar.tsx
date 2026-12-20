"use client";

import { ClerkLoaded, ClerkLoading, UserButton } from "@clerk/nextjs";
import {
  Bot,
  ChevronsLeft,
  ChevronsRight,
  Plus,
  Search,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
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
  useSidebar,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { BotAvatar, CreateBotDialog } from "@/modules/bots";
import {
  CreateGroupDialog,
  type DmChannelItem,
  GroupAvatar,
  type GroupChannelItem,
  type SelectableBot,
} from "@/modules/chat";
import { ChatSearchDialog } from "./chat-search-dialog";

export interface WorkspaceSidebarProps {
  channels?: DmChannelItem[];
  groups?: GroupChannelItem[];
  availableBots?: SelectableBot[];
}

export function WorkspaceSidebar({
  channels = [],
  groups = [],
  availableBots = [],
}: WorkspaceSidebarProps) {
  const { state, toggleSidebar, setOpenMobile } = useSidebar();
  const pathname = usePathname();
  const [createBotOpen, setCreateBotOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const isCollapsed = state === "collapsed";

  return (
    <>
      <Sidebar collapsible="icon">
        <SidebarHeader className="p-2">
          <div className="flex items-center justify-between gap-1 group-data-[collapsible=icon]:flex-col">
            <Link
              href="/dashboard"
              className="truncate px-2 py-1 text-lg font-semibold tracking-tight group-data-[collapsible=icon]:hidden"
            >
              Echos
            </Link>

            <div className="flex items-center gap-1 group-data-[collapsible=icon]:flex-col">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Create new"
                      title="Create new"
                    />
                  }
                >
                  <Plus className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  <DropdownMenuItem onClick={() => setCreateBotOpen(true)}>
                    <Bot className="size-4" />
                    <span>Create new bot</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setCreateGroupOpen(true)}>
                    <Users className="size-4" />
                    <span>Create new group</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={toggleSidebar}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {isCollapsed ? (
                  <ChevronsRight className="size-4" />
                ) : (
                  <ChevronsLeft className="size-4" />
                )}
              </Button>
            </div>
          </div>

          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Search chats (⌘K)"
                onClick={() => setSearchOpen(true)}
                className="border border-sidebar-border/70 bg-sidebar-accent/40 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <Search className="size-4 shrink-0" />
                <span className="flex-1 text-left">Search</span>
                <Kbd className="ml-auto text-[10px] group-data-[collapsible=icon]:hidden">
                  ⌘K
                </Kbd>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          {groups.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>Groups</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {groups.map((group) => {
                    const href = `/dashboard/chat/${group.id}`;
                    const isActive = pathname === href;

                    return (
                      <SidebarMenuItem key={group.id}>
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={group.name}
                          onClick={() => setOpenMobile(false)}
                          render={<Link href={href} />}
                        >
                          <GroupAvatar
                            bots={group.bots}
                            size={18}
                            maxVisible={2}
                          />
                          <span className="truncate">{group.name}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}

          <SidebarGroup>
            <SidebarGroupLabel>Chats</SidebarGroupLabel>
            <SidebarGroupContent>
              {channels.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                  No chats yet
                </p>
              ) : (
                <SidebarMenu>
                  {channels.map((channel) => {
                    const href = `/dashboard/chat/${channel.id}`;
                    const isActive = pathname === href;

                    return (
                      <SidebarMenuItem key={channel.id}>
                        <SidebarMenuButton
                          isActive={isActive}
                          tooltip={channel.bot.name}
                          onClick={() => setOpenMobile(false)}
                          render={<Link href={href} />}
                        >
                          <BotAvatar
                            seed={channel.bot.avatarSeed}
                            size={20}
                            alt={`${channel.bot.name} avatar`}
                            className="rounded-md"
                          />
                          <span className="truncate">{channel.bot.name}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter className="p-2">
          <div className="flex items-center justify-between gap-2 px-1 py-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none">
              <ClerkLoading>
                <div className="flex items-center gap-2.5 px-1.5 py-1 group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0">
                  <Skeleton className="size-7 shrink-0 rounded-full" />
                  <Skeleton className="h-4 w-24 rounded-md group-data-[collapsible=icon]:hidden" />
                </div>
              </ClerkLoading>
              <ClerkLoaded>
                <UserButton
                  showName
                  appearance={{
                    elements: {
                      rootBox: "w-full",
                      userButtonTrigger:
                        "w-full justify-start! rounded-xl px-1.5 py-1 hover:bg-sidebar-accent focus:shadow-none",
                      userButtonBox:
                        "flex-row-reverse! gap-2.5 group-data-[collapsible=icon]:gap-0",
                      userButtonOuterIdentifier:
                        "truncate text-sm font-medium text-sidebar-foreground group-data-[collapsible=icon]:hidden",
                      avatarBox: "size-7 shrink-0",
                    },
                  }}
                />
              </ClerkLoaded>
            </div>
            <ThemeToggle />
          </div>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <CreateBotDialog open={createBotOpen} onOpenChange={setCreateBotOpen} />
      <CreateGroupDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        availableBots={availableBots}
      />
      <ChatSearchDialog
        channels={channels}
        groups={groups}
        open={searchOpen}
        onOpenChange={setSearchOpen}
      />
    </>
  );
}
