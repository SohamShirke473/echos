"use client";

import { cn } from "@/lib/utils";
import { BotAvatar } from "@/modules/bots";
import type { ChatBotSummary } from "../queries";

export interface MentionMenuProps {
  bots: ChatBotSummary[];
  selectedIndex: number;
  onSelect: (bot: ChatBotSummary) => void;
  onHover: (index: number) => void;
}

export function MentionMenu({
  bots,
  selectedIndex,
  onSelect,
  onHover,
}: MentionMenuProps) {
  if (bots.length === 0) {
    return null;
  }

  return (
    <div
      role="listbox"
      aria-label="Mention a bot"
      className="absolute right-0 bottom-full left-0 z-20 mb-2 max-h-56 overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg"
    >
      {bots.map((bot, index) => {
        const isSelected = index === selectedIndex;
        return (
          <button
            key={bot.id}
            type="button"
            role="option"
            aria-selected={isSelected}
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(bot);
            }}
            onMouseEnter={() => onHover(index)}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
              isSelected
                ? "bg-muted text-foreground"
                : "text-popover-foreground hover:bg-muted/60",
            )}
          >
            <BotAvatar
              seed={bot.avatarSeed}
              size={24}
              alt={`${bot.name} avatar`}
              className="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">@{bot.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {bot.job}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
