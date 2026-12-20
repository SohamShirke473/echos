"use client";

import { Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { BotAvatar } from "@/modules/bots";

export interface GroupAvatarBot {
  id: string;
  name: string;
  avatarSeed: string;
}

export interface GroupAvatarProps {
  bots: GroupAvatarBot[];
  size?: number;
  maxVisible?: number;
  className?: string;
}

export function GroupAvatar({
  bots,
  size = 24,
  maxVisible = 3,
  className,
}: GroupAvatarProps) {
  if (bots.length === 0) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground ring-1 ring-border/60",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Users className="size-3.5" />
      </span>
    );
  }

  const visibleBots = bots.slice(0, maxVisible);
  const overflowCount = bots.length - visibleBots.length;

  return (
    <span
      className={cn("inline-flex shrink-0 items-center -space-x-2", className)}
    >
      {visibleBots.map((bot) => (
        <BotAvatar
          key={bot.id}
          seed={bot.avatarSeed}
          size={size}
          alt={`${bot.name} avatar`}
          className="rounded-lg ring-2 ring-background"
        />
      ))}
      {overflowCount > 0 && (
        <span
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-background"
          style={{ width: size, height: size }}
        >
          +{overflowCount}
        </span>
      )}
    </span>
  );
}
