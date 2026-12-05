"use client";

import { formatDistanceToNowStrict } from "date-fns";
import { startTransition, useEffect, useState } from "react";

type ChatRelativeTimeProps = {
  className?: string;
  date: Date;
};

const fallbackFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function ChatRelativeTime({ className, date }: ChatRelativeTimeProps) {
  const [relativeTime, setRelativeTime] = useState<string | null>(null);

  useEffect(() => {
    startTransition(() => {
      setRelativeTime(formatDistanceToNowStrict(date));
    });
  }, [date]);

  return (
    <time className={className} dateTime={date.toISOString()}>
      {relativeTime ?? fallbackFormatter.format(date)}
    </time>
  );
}
