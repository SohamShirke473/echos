"use client";

import { CableIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { IntegrationsDialog } from "@/features/integrations/components/integrations-dialog";

const integrationsHref = "/dashboard/integrations";
const navigation = [
  {
    href: integrationsHref,
    label: "Integrations",
    icon: CableIcon,
  },
];

function NavigationList({
  pathname,
  onOpenIntegrations,
  integrationsOpen = false,
}: {
  pathname?: string;
  onOpenIntegrations?: () => void;
  integrationsOpen?: boolean;
}) {
  return (
    <SidebarGroup>
      <SidebarGroupLabel>Workspace</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <SidebarMenuItem key={item.href}>
                <SidebarMenuButton
                  isActive={
                    integrationsOpen ||
                    (pathname !== undefined &&
                      (pathname === item.href ||
                        pathname.startsWith(`${item.href}/`)))
                  }
                  onClick={onOpenIntegrations}
                  render={
                    onOpenIntegrations ? undefined : <Link href={item.href} />
                  }
                  tooltip={item.label}
                  type={onOpenIntegrations ? "button" : undefined}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                  <kbd className="ml-auto rounded border border-sidebar-border px-1.5 py-0.5 text-[10px] font-medium text-sidebar-foreground/60 group-data-[collapsible=icon]:hidden">
                    ⌘ / Ctrl I
                  </kbd>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function DashboardNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (
        isEditing ||
        event.key.toLowerCase() !== "i" ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }

      event.preventDefault();

      if (
        new URLSearchParams(window.location.search).get("dialog") ===
        "integrations"
      ) {
        return;
      }

      setOpen(true);
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <>
      <NavigationList
        integrationsOpen={open}
        onOpenIntegrations={() => setOpen(true)}
        pathname={pathname}
      />
      <IntegrationsDialog onOpenChange={setOpen} open={open} />
    </>
  );
}

export function DashboardNavigationFallback() {
  return <NavigationList />;
}
