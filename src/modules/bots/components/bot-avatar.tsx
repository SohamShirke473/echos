"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { getBotAvatarDataUri } from "../avatar";

export interface BotAvatarProps {
  seed: string;
  animated?: boolean;
  size?: number;
  alt?: string;
  className?: string;
}

export function BotAvatar({
  seed,
  animated = false,
  size = 32,
  alt,
  className,
}: BotAvatarProps) {
  const src = useMemo(
    () => getBotAvatarDataUri(seed, Math.max(size * 2, 64)),
    [seed, size],
  );

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-border/60",
        animated &&
          "animate-bot-float transition-transform duration-300 ease-out hover:scale-105 motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:scale-100",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {/* biome-ignore lint/performance/noImgElement: Data URI SVG generated locally by DiceBear */}
      <img
        src={src}
        alt={alt ?? `${seed || "Bot"} avatar`}
        width={size}
        height={size}
        decoding="async"
        className={cn(
          "size-full object-cover select-none",
          animated &&
            "animate-in fade-in-0 zoom-in-95 duration-200 motion-reduce:animate-none",
        )}
        key={animated ? seed : undefined}
      />
    </span>
  );
}
