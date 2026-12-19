"use client";

import { ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";

export function WorkspaceHeader() {
  const { isMobile, openMobile, toggleSidebar } = useSidebar();

  if (!isMobile || openMobile) {
    return null;
  }

  return (
    <header className="flex h-12 shrink-0 items-center px-3">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={toggleSidebar}
        aria-label="Open sidebar"
      >
        <ChevronsRight className="size-4" />
      </Button>
    </header>
  );
}
