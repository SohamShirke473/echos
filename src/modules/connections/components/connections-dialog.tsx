"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ExternalLink,
  Plug,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import type { Connection, ConnectionStatus } from "@/db/schema";
import { cn } from "@/lib/utils";
import {
  browseToolkits,
  disconnectConnection,
  getWorkspaceConnections,
  refreshWorkspaceConnections,
  startConnection,
} from "../actions";
import type { CatalogToolkit } from "../composio";

export interface ConnectionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function StatusDot({ status }: { status: ConnectionStatus }) {
  const colorClass =
    status === "active"
      ? "bg-emerald-500"
      : status === "pending"
        ? "bg-amber-500"
        : "bg-destructive";
  const label =
    status === "active"
      ? "Active"
      : status === "pending"
        ? "Pending"
        : status === "expired"
          ? "Expired"
          : "Failed";

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", colorClass)} />
      {label}
    </span>
  );
}

function ToolkitIcon({
  logo,
  name,
  size = "md",
}: {
  logo: string | null | undefined;
  name: string;
  size?: "sm" | "md";
}) {
  const boxClass = size === "sm" ? "size-7 p-1" : "size-9 p-1.5";
  if (logo) {
    return (
      // biome-ignore lint/performance/noImgElement: external Composio catalog icons have dynamic origins
      <img
        src={logo}
        alt={`${name} icon`}
        className={cn(
          "shrink-0 rounded-lg border border-border/60 bg-background object-contain",
          boxClass,
        )}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted text-xs font-medium text-muted-foreground",
        size === "sm" ? "size-7 text-[10px]" : "size-9",
      )}
    >
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

export function ConnectionsDialog({
  open,
  onOpenChange,
}: ConnectionsDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [connectingSlug, setConnectingSlug] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<Connection | null>(
    null,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [isDisconnecting, startDisconnectTransition] = useTransition();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "j" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const connectionsQuery = useQuery({
    queryKey: ["workspace-connections"],
    queryFn: () => getWorkspaceConnections({ sync: true }),
    enabled: open,
  });

  const toolkitsQuery = useQuery({
    queryKey: ["composio-toolkits", debouncedSearch],
    queryFn: async () => {
      const result = await browseToolkits(debouncedSearch);
      if (!result.success) {
        throw new Error(result.error);
      }
      return result.data;
    },
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;

    const handleConnectionEvent = (payload: unknown) => {
      if (!payload || typeof payload !== "object") return;
      const record = payload as { type?: unknown; message?: unknown };
      if (record.type === "echos:connection-updated") {
        setActionError(null);
        void queryClient.invalidateQueries({
          queryKey: ["workspace-connections"],
        });
        void queryClient.invalidateQueries({
          queryKey: ["bot-connections-state"],
        });
        router.refresh();
      } else if (record.type === "echos:connection-error") {
        setActionError(
          typeof record.message === "string"
            ? record.message
            : "Connection failed. Please try again.",
        );
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleConnectionEvent(event.data);
    };

    const channel =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("echos:connections")
        : null;

    if (channel) {
      channel.onmessage = (event) => {
        handleConnectionEvent(event.data);
      };
    }

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      channel?.close();
    };
  }, [open, queryClient, router]);

  const workspaceConnections = connectionsQuery.data ?? [];

  const connectionBySlug = useMemo(() => {
    const map = new Map<string, Connection>();
    for (const conn of workspaceConnections) {
      map.set(conn.toolkitSlug.toLowerCase(), conn);
    }
    return map;
  }, [workspaceConnections]);

  const handleRefresh = () => {
    setActionError(null);
    startRefreshTransition(async () => {
      const result = await refreshWorkspaceConnections();
      if (!result.success) {
        setActionError(result.error);
        return;
      }
      queryClient.setQueryData(["workspace-connections"], result.data);
      void queryClient.invalidateQueries({
        queryKey: ["bot-connections-state"],
      });
      router.refresh();
    });
  };

  const handleConnect = async (toolkit: {
    slug: string;
    name: string;
    logo?: string | null;
  }) => {
    setActionError(null);
    setConnectingSlug(toolkit.slug);
    try {
      const result = await startConnection({
        toolkitSlug: toolkit.slug,
        displayName: toolkit.name,
        logoUrl: toolkit.logo ?? null,
      });

      if (!result.success) {
        setActionError(result.error);
        return;
      }

      if (result.data.redirectUrl) {
        window.open(
          result.data.redirectUrl,
          "composio-connect",
          "width=560,height=720,noopener,noreferrer",
        );
      }

      await queryClient.invalidateQueries({
        queryKey: ["workspace-connections"],
      });
    } finally {
      setConnectingSlug(null);
    }
  };

  const handleConfirmDisconnect = () => {
    if (!disconnectTarget) return;
    const targetId = disconnectTarget.id;
    setActionError(null);

    startDisconnectTransition(async () => {
      const result = await disconnectConnection(targetId);
      if (!result.success) {
        setActionError(result.error);
        return;
      }
      setDisconnectTarget(null);
      await queryClient.invalidateQueries({
        queryKey: ["workspace-connections"],
      });
      await queryClient.invalidateQueries({
        queryKey: ["bot-connections-state"],
      });
      router.refresh();
    });
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[88svh] flex-col gap-0 overflow-hidden p-0 sm:h-[580px] sm:max-w-3xl">
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            {/* Left Sidebar: Connected Apps */}
            <aside className="flex w-full shrink-0 flex-col border-b border-border/60 bg-muted/25 sm:w-64 sm:border-r sm:border-b-0">
              <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium tracking-wide text-muted-foreground">
                    Connected
                  </span>
                  {workspaceConnections.length > 0 && (
                    <Badge
                      variant="secondary"
                      className="h-4 min-w-4 rounded-md px-1 text-[10px] font-medium"
                    >
                      {workspaceConnections.length}
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={handleRefresh}
                  disabled={isRefreshing || connectionsQuery.isFetching}
                  title="Refresh connection status"
                  aria-label="Refresh connection status"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <RefreshCw
                    className={
                      isRefreshing || connectionsQuery.isFetching
                        ? "size-3.5 animate-spin"
                        : "size-3.5"
                    }
                  />
                </Button>
              </div>

              <ScrollArea className="max-h-44 flex-1 px-2.5 pb-3 sm:max-h-none">
                {connectionsQuery.isLoading ? (
                  <div className="flex h-32 items-center justify-center">
                    <Spinner className="size-4 text-muted-foreground" />
                  </div>
                ) : workspaceConnections.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-3 py-10 text-center">
                    <div className="mb-2.5 flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <Plug className="size-4" />
                    </div>
                    <p className="text-xs font-medium text-foreground/80">
                      No connected apps
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Pick an app on the right to connect it to your workspace.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    {workspaceConnections.map((conn) => {
                      const isConnecting = connectingSlug === conn.toolkitSlug;
                      return (
                        <div
                          key={conn.id}
                          className="group flex items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <ToolkitIcon
                              logo={conn.logoUrl}
                              name={conn.displayName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-medium leading-tight">
                                {conn.displayName}
                              </p>
                              <StatusDot status={conn.status} />
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100">
                            {conn.status !== "active" && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                disabled={isConnecting}
                                onClick={() =>
                                  handleConnect({
                                    slug: conn.toolkitSlug,
                                    name: conn.displayName,
                                    logo: conn.logoUrl,
                                  })
                                }
                                title={`Reconnect ${conn.displayName}`}
                                aria-label={`Reconnect ${conn.displayName}`}
                              >
                                {isConnecting ? (
                                  <Spinner className="size-3" />
                                ) : (
                                  <ExternalLink className="size-3.5" />
                                )}
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setDisconnectTarget(conn)}
                              aria-label={`Disconnect ${conn.displayName}`}
                              title={`Disconnect ${conn.displayName}`}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ScrollArea>
            </aside>

            {/* Right Pane: Browse & Connect Apps */}
            <div className="flex min-h-0 flex-1 flex-col">
              <DialogHeader className="px-6 pt-5 pb-3 pr-12">
                <DialogTitle className="text-base font-semibold">
                  Connections
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Connect apps once at the workspace level, then enable them per
                  bot in bot settings.
                </DialogDescription>
              </DialogHeader>

              <div className="px-6 pb-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search apps (e.g. Gmail, GitHub, Notion)..."
                    className="h-9 rounded-lg bg-muted/40 pl-9 text-sm"
                  />
                </div>
              </div>

              {actionError && (
                <div className="px-6 pb-2">
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {actionError}
                  </div>
                </div>
              )}

              <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
                {toolkitsQuery.isLoading ? (
                  <div className="flex h-64 items-center justify-center">
                    <Spinner className="size-5 text-muted-foreground" />
                  </div>
                ) : toolkitsQuery.isError ? (
                  <div
                    role="alert"
                    className="mx-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {toolkitsQuery.error instanceof Error
                      ? toolkitsQuery.error.message
                      : "Failed to load apps"}
                  </div>
                ) : (toolkitsQuery.data ?? []).length === 0 ? (
                  <div className="flex h-56 flex-col items-center justify-center px-6 text-center">
                    <p className="text-sm font-medium">No matching apps</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try searching for a different app or toolkit name.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1 px-2">
                    {(toolkitsQuery.data ?? []).map(
                      (toolkit: CatalogToolkit) => {
                        const existing = connectionBySlug.get(
                          toolkit.slug.toLowerCase(),
                        );
                        const isConnected = existing?.status === "active";
                        const isConnecting = connectingSlug === toolkit.slug;

                        return (
                          <div
                            key={toolkit.slug}
                            className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-muted/50"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <ToolkitIcon
                                logo={toolkit.logo}
                                name={toolkit.name}
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium leading-tight">
                                  {toolkit.name}
                                </p>
                                {toolkit.description && (
                                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                    {toolkit.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant={isConnected ? "outline" : "secondary"}
                              size="sm"
                              disabled={isConnecting}
                              onClick={() => handleConnect(toolkit)}
                              className="h-8 shrink-0 rounded-lg px-3 text-xs font-medium"
                            >
                              {isConnecting ? (
                                <Spinner className="size-3.5" />
                              ) : isConnected ? (
                                <Check className="size-3.5 text-emerald-500" />
                              ) : (
                                <ExternalLink className="size-3.5" />
                              )}
                              {isConnected ? "Connected" : "Connect"}
                            </Button>
                          </div>
                        );
                      },
                    )}
                  </div>
                )}
              </ScrollArea>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(disconnectTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !isDisconnecting) {
            setDisconnectTarget(null);
          }
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect app?</AlertDialogTitle>
            <AlertDialogDescription>
              This will disconnect{" "}
              <span className="font-medium text-foreground">
                {disconnectTarget?.displayName}
              </span>{" "}
              from your workspace and remove it from any bots using it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDisconnecting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDisconnecting}
              onClick={handleConfirmDisconnect}
            >
              {isDisconnecting && <Spinner className="size-3.5" />}
              {isDisconnecting ? "Disconnecting..." : "Disconnect"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
