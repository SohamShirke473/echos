"use client";

import { MessageSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
import { Spinner } from "@/components/ui/spinner";
import { BotAvatar } from "@/modules/bots";
import {
  type DmChannelItem,
  GroupAvatar,
  type GroupChannelItem,
} from "@/modules/chat";

interface MessageSearchResult {
  id: string;
  channelId: string;
  sessionId: string | null;
  channelType: "dm" | "group";
  channelName: string;
  botAvatarSeed: string | null;
  sessionTitle: string | null;
  role: "user" | "assistant" | "system";
  snippet: string;
  createdAt: string;
  matchType: "semantic" | "keyword";
}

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
  const [query, setQuery] = useState("");
  const [messageResults, setMessageResults] = useState<MessageSearchResult[]>(
    [],
  );
  const [isSearchingMessages, setIsSearchingMessages] = useState(false);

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

  useEffect(() => {
    if (!open) {
      setQuery("");
      setMessageResults([]);
      setIsSearchingMessages(false);
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setMessageResults([]);
      setIsSearchingMessages(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingMessages(true);
      try {
        const res = await fetch(
          `/api/search/messages?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            results?: MessageSearchResult[];
          };
          setMessageResults(data.results ?? []);
        }
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          console.error("Message search failed:", error);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingMessages(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const handleSelectChannel = (channelId: string) => {
    onOpenChange(false);
    router.push(`/dashboard/chat/${channelId}`);
  };

  const handleSelectMessage = (result: MessageSearchResult) => {
    onOpenChange(false);
    const params = new URLSearchParams();
    if (result.sessionId) {
      params.set("sessionId", result.sessionId);
    }
    params.set("messageId", result.id);
    router.push(`/dashboard/chat/${result.channelId}?${params.toString()}`);
  };

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return groups;
    return groups.filter((group) => {
      const memberNames = group.bots.map((bot) => bot.name).join(" ");
      return (
        group.name.toLowerCase().includes(normalizedQuery) ||
        memberNames.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [groups, normalizedQuery]);

  const filteredChannels = useMemo(() => {
    if (!normalizedQuery) return channels;
    return channels.filter(
      (channel) =>
        channel.bot.name.toLowerCase().includes(normalizedQuery) ||
        channel.bot.job.toLowerCase().includes(normalizedQuery),
    );
  }, [channels, normalizedQuery]);

  const hasAnyResults =
    filteredGroups.length > 0 ||
    filteredChannels.length > 0 ||
    messageResults.length > 0;

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search chats"
      description="Search chats, groups, and past messages semantically"
    >
      <Command shouldFilter={false}>
        <CommandInput
          placeholder="Search chats, groups, or past messages..."
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          {!hasAnyResults && !isSearchingMessages && (
            <CommandEmpty>No chats or messages found.</CommandEmpty>
          )}
          {filteredGroups.length > 0 && (
            <CommandGroup heading="Groups">
              {filteredGroups.map((group) => {
                const memberNames = group.bots
                  .map((bot) => bot.name)
                  .join(", ");
                return (
                  <CommandItem
                    key={group.id}
                    value={`group:${group.id}`}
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
          {filteredGroups.length > 0 && filteredChannels.length > 0 && (
            <CommandSeparator />
          )}
          {filteredChannels.length > 0 && (
            <CommandGroup heading="Direct Messages">
              {filteredChannels.map((channel) => (
                <CommandItem
                  key={channel.id}
                  value={`dm:${channel.id}`}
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
          {(filteredGroups.length > 0 || filteredChannels.length > 0) &&
            (messageResults.length > 0 || isSearchingMessages) && (
              <CommandSeparator />
            )}
          {isSearchingMessages && messageResults.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
              <Spinner className="size-3.5" />
              Searching all messages semantically…
            </div>
          )}
          {messageResults.length > 0 && (
            <CommandGroup heading="Messages">
              {messageResults.map((result) => (
                <CommandItem
                  key={result.id}
                  value={`msg:${result.id}`}
                  onSelect={() => handleSelectMessage(result)}
                >
                  {result.botAvatarSeed ? (
                    <BotAvatar
                      seed={result.botAvatarSeed}
                      size={22}
                      alt={result.channelName}
                      className="shrink-0 rounded-lg"
                    />
                  ) : (
                    <MessageSquare className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-medium">
                        {result.channelName}
                        {result.sessionTitle ? ` · ${result.sessionTitle}` : ""}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground uppercase">
                        {result.matchType}
                      </span>
                    </div>
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {result.snippet}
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
