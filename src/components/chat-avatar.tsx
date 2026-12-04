import { ChatAvatar as BotAvatar } from "@/components/chatAvatar";
import { getBotAvatarSeed } from "@/lib/bot-avatars";

type ChatAvatarProps = {
  avatar: number;
};

export function ChatAvatar({ avatar }: ChatAvatarProps) {
  return (
    <BotAvatar seed={getBotAvatarSeed(avatar)} className="size-10 rounded-xl" />
  );
}
