"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { getBotAvatarSeed } from "@/features/bots/avatar";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import type { SidebarChat } from "@/features/chats/actions";

type ChatSearchDialogProps = {
  chats: SidebarChat[];
};

export function ChatSearchDialog({ chats }: ChatSearchDialogProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        event.key.toLowerCase() === "k" &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        setOpen(true);
      }
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery("");
    }
  }

  function openChat(chatId: string) {
    handleOpenChange(false);
    router.push(`/dashboard/chats/${chatId}`);
  }

  return (
    <>
      <SidebarGroup className="pb-0">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                aria-label="Search chats"
                title="Search chats"
                onClick={() => setOpen(true)}
              >
                <SearchIcon aria-hidden="true" />
                <span className="group-data-[collapsible=icon]:hidden">
                  Search chats
                </span>
                <kbd className="ml-auto rounded border border-sidebar-border px-1.5 py-0.5 text-[10px] font-medium text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
                  ⌘ / Ctrl K
                </kbd>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>

      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Search chats"
        description="Find a chat by its name or bot name."
      >
        <Command>
          <CommandInput
            autoFocus
            onValueChange={setQuery}
            placeholder="Search your chats…"
            value={query}
          />
          <CommandList>
            <CommandEmpty>
              {chats.length === 0 ? "No chats yet." : "No matching chats."}
            </CommandEmpty>
            <CommandGroup heading="Chats">
              {chats.map((chat) => (
                <CommandItem
                  key={chat.id}
                  value={`${chat.name} ${chat.botName ?? ""} ${chat.id}`}
                  className="h-12 gap-3 px-3"
                  onSelect={() => openChat(chat.id)}
                >
                  <BotAvatarImage
                    seed={getBotAvatarSeed(chat.botAvatar)}
                    className="size-8"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {chat.name}
                  </span>
                  <time
                    dateTime={chat.lastMessageAt.toISOString()}
                    className="shrink-0 text-xs font-normal text-muted-foreground"
                  >
                    {formatDistanceToNowStrict(chat.lastMessageAt)}
                  </time>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
