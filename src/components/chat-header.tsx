import type { ChatWithMember } from "@/actions/chats";
import { BotSettingsDrawer } from "@/components/bot-settings-drawer";
import { ChatAvatar } from "@/components/chat-avatar";

type ChatHeaderProps = {
  chat: ChatWithMember;
};

export function ChatHeader({ chat }: ChatHeaderProps) {
  return (
    <header className="dashboard-chat-header flex h-12 items-center gap-3 bg-background px-5">
      <ChatAvatar avatar={chat.member.avatar} />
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
