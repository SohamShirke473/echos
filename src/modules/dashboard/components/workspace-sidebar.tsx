"use client";

import { UserButton } from "@clerk/nextjs";
import { Bot, ChevronsLeft, ChevronsRight, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { CreateBotDialog } from "@/modules/bots";

export function WorkspaceSidebar() {
  const { state, toggleSidebar } = useSidebar();
  const [createBotOpen, setCreateBotOpen] = useState(false);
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
        </SidebarHeader>

        <SidebarContent />

        <SidebarFooter className="p-2">
          <div className="flex items-center justify-between gap-2 px-1 py-1 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:px-0">
            <div className="min-w-0 flex-1 group-data-[collapsible=icon]:flex-none">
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
            </div>
            <ThemeToggle />
          </div>
        </SidebarFooter>

        <SidebarRail />
      </Sidebar>

      <CreateBotDialog open={createBotOpen} onOpenChange={setCreateBotOpen} />
    </>
  );
}
