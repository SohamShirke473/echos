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
  CommandSeparator,
} from "@/components/ui/command";
import { BotAvatar } from "@/modules/bots";
import {
  type DmChannelItem,
  GroupAvatar,
  type GroupChannelItem,
} from "@/modules/chat";

export interface ChatSearchDialogProps {
  channels: DmChannelItem[];
  groups?: GroupChannelItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ChatSearchDialog({
  channels,
  groups = [],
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
      description="Search and jump to a bot or group chat"
    >
      <Command>
        <CommandInput placeholder="Search chats and groups..." />
        <CommandList>
          <CommandEmpty>No chats found.</CommandEmpty>
          {groups.length > 0 && (
            <CommandGroup heading="Groups">
              {groups.map((group) => {
                const memberNames = group.bots
                  .map((bot) => bot.name)
                  .join(", ");
                return (
                  <CommandItem
                    key={group.id}
                    value={`${group.name} ${memberNames}`}
                    onSelect={() => handleSelectChannel(group.id)}
                  >
                    <GroupAvatar
                      bots={group.bots}
                      size={22}
                      maxVisible={2}
                      className="shrink-0"
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{group.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {memberNames || "No active bots"}
                      </span>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}
          {groups.length > 0 && channels.length > 0 && <CommandSeparator />}
          {channels.length > 0 && (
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
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
