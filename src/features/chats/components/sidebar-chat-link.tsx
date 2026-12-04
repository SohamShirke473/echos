"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SidebarMenuButton } from "@/components/ui/sidebar";

type SidebarChatLinkProps = {
  chatId: string;
  children: ReactNode;
  name: string;
};

export function SidebarChatLink({
  chatId,
  children,
  name,
}: SidebarChatLinkProps) {
  const href = `/dashboard/chats/${chatId}`;
  const isActive = usePathname() === href;

  return (
    <SidebarMenuButton
      render={<Link href={href} aria-current={isActive ? "page" : undefined} />}
      isActive={isActive}
      size="lg"
      tooltip={name}
      className="h-12 gap-3"
    >
      {children}
    </SidebarMenuButton>
  );
}
