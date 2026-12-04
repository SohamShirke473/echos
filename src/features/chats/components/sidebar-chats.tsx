"use client";

import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNowStrict } from "date-fns";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { getBotAvatarSeed } from "@/features/bots/avatar";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";
import { getSidebarChats, type SidebarChat } from "@/features/chats/actions";
import { ChatSearchDialog } from "@/features/chats/components/chat-search-dialog";
import { SidebarChatLink } from "@/features/chats/components/sidebar-chat-link";
import { chatQueryKeys } from "@/features/chats/queries";

type SidebarChatsProps = {
  initialChats: SidebarChat[];
};

export function SidebarChats({ initialChats }: SidebarChatsProps) {
  const { data: chats } = useQuery({
    queryKey: chatQueryKeys.sidebar(),
    queryFn: getSidebarChats,
    initialData: initialChats,
    staleTime: 30_000,
  });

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
                  <SidebarChatLink chatId={chat.id} name={chat.name}>
                    <BotAvatarImage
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
                  </SidebarChatLink>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
    </>
  );
}
