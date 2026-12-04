"use client";

import { BotIcon, PlusIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import { BotDialog } from "@/components/bot-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SidebarCreateMenu() {
  const [createBotOpen, setCreateBotOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Create"
              title="Create"
              className="rounded-md text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            />
          }
        >
          <PlusIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => setCreateBotOpen(true)}>
              <BotIcon aria-hidden="true" />
              Create bot
            </DropdownMenuItem>
            <DropdownMenuItem disabled>
              <UsersIcon aria-hidden="true" />
              Create group chat
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <BotDialog
        open={createBotOpen}
        onOpenChange={setCreateBotOpen}
        trigger={null}
      />
    </>
  );
}
