"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { BotAvatar } from "@/modules/bots";
import type { DmChannelItem } from "@/modules/chat";

export interface ChatSearchDialogProps {
  channels: DmChannelItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChatSearchDialog({
  channels,
  open,
  onOpenChange,
}: ChatSearchDialogProps) {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  const handleSelectChannel = (channelId: string) => {
    onOpenChange(false);
    router.push(`/dashboard/chat/${channelId}`);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search chats"
      description="Search and jump to a bot chat"
    >
      <Command>
        <CommandInput placeholder="Search chats..." />
        <CommandList>
          <CommandEmpty>No chats found.</CommandEmpty>
          <CommandGroup heading="Direct Messages">
            {channels.map((channel) => (
              <CommandItem
                key={channel.id}
                value={`${channel.bot.name} ${channel.bot.job}`}
                onSelect={() => handleSelectChannel(channel.id)}
              >
                <BotAvatar
                  seed={channel.bot.avatarSeed}
                  size={24}
                  alt={`${channel.bot.name} avatar`}
                  className="rounded-lg"
                />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">
                    {channel.bot.name}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {channel.bot.job}
                  </span>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
