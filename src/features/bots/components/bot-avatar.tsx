import { getBotAvatarSeed } from "@/features/bots/avatar";
import { BotAvatarImage } from "@/features/bots/components/bot-avatar-image";

type BotAvatarProps = {
  avatar: number;
};

export function BotAvatar({ avatar }: BotAvatarProps) {
  return (
    <BotAvatarImage
      seed={getBotAvatarSeed(avatar)}
      className="size-10 rounded-xl"
    />
  );
}
