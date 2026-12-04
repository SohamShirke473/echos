import { Avatar, Style } from "@dicebear/core";
import gaze3d from "@dicebear/styles/gaze-3d.json" with { type: "json" };
import { cn } from "cn";
import Image from "next/image";

const gaze3dStyle = new Style(gaze3d);

type BotAvatarImageProps = {
  seed: string;
  animate?: boolean;
  className?: string;
};

export function BotAvatarImage({
  seed,
  animate = false,
  className,
}: BotAvatarImageProps) {
  const src = new Avatar(gaze3dStyle, {
    seed,
    size: 32,
    animation: animate,
    animationRespectReducedMotion: true,
  }).toDataUri();

  return (
    <Image
      alt=""
      aria-hidden="true"
      className={cn("size-8 shrink-0 rounded-full", className)}
      height={32}
      src={src}
      unoptimized
      width={32}
    />
  );
}
