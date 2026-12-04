import { SidebarTrigger } from "@/components/ui/sidebar";
import { BotAvatar } from "@/features/bots/components/bot-avatar";
import { BotSettingsDrawer } from "@/features/bots/components/bot-settings-drawer";
import type { ChatWithMember } from "@/features/chats/actions";

type ChatHeaderProps = {
  chat: ChatWithMember;
};

export function ChatHeader({ chat }: ChatHeaderProps) {
  return (
    <header className="dashboard-chat-header flex h-14 items-center gap-3 bg-background px-4 sm:px-5">
      <SidebarTrigger className="-ml-1" />
      <BotAvatar avatar={chat.member.avatar} />
      <h1 className="truncate text-base font-semibold tracking-tight">
        {chat.name}
      </h1>
      <BotSettingsDrawer
        chatId={chat.id}
        initialValues={{
          name: chat.name,
          job: chat.member.job,
          avatar: chat.member.avatar,
          instructions: chat.member.instructions,
        }}
      />
    </header>
  );
}
