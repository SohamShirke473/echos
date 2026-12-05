"use client";

import { CableIcon, CircleCheckIcon, LoaderCircle, XIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntegrationsOverviewAction } from "@/features/integrations/actions";
import { ConnectedIntegrationRow } from "@/features/integrations/components/connected-integration-row";
import { IntegrationCatalog } from "@/features/integrations/components/integration-catalog";
import type {
  ConnectedIntegration,
  IntegrationCallbackStatus,
} from "@/features/integrations/schema";

type IntegrationsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status?: IntegrationCallbackStatus;
};

export function IntegrationsDialog({
  open,
  onOpenChange,
  status,
}: IntegrationsDialogProps) {
  const [connections, setConnections] = useState<ConnectedIntegration[] | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBanner, setShowBanner] = useState(false);

  const loadConnections = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getIntegrationsOverviewAction();

      if (result.success) {
        setConnections(result.connections);
      } else {
        setError(result.error);
      }
    } catch {
      setError("We couldn’t load your integrations. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    setShowBanner(status !== undefined);
    void loadConnections();
  }, [open, status, loadConnections]);

  function handleDisconnected(connectionId: string) {
    setConnections((current) =>
      current
        ? current.filter((connection) => connection.id !== connectionId)
        : current,
    );
  }

  function dismissBanner() {
    setShowBanner(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(88dvh,860px)] max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(94vw,80rem)]">
        <DialogHeader className="border-b px-6 py-5 pr-14 text-left">
          <DialogTitle className="text-lg">Integrations</DialogTitle>
          <DialogDescription>
            Connect apps once, then enable each one under a bot’s App access.
          </DialogDescription>
        </DialogHeader>

        {(error || (showBanner && status)) && (
          <div className="space-y-2 border-b px-5 py-3">
            {showBanner && status === "success" && (
              <Alert>
                <CircleCheckIcon aria-hidden="true" />
                <AlertTitle>App connected</AlertTitle>
                <AlertDescription>
                  Enable it under a bot’s App access before the bot can use it.
                </AlertDescription>
                <AlertAction>
                  <Button
                    aria-label="Dismiss"
                    onClick={dismissBanner}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </AlertAction>
              </Alert>
            )}

            {showBanner && status === "failed" && (
              <Alert variant="destructive">
                <AlertTitle>Connection didn’t finish</AlertTitle>
                <AlertDescription>
                  We couldn’t complete that connection. Try again from the app
                  list.
                </AlertDescription>
                <AlertAction>
                  <Button
                    aria-label="Dismiss"
                    onClick={dismissBanner}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                </AlertAction>
              </Alert>
            )}

            {error && (
              <Alert variant="destructive">
                <AlertTitle>Connected apps unavailable</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-3">
                  <span>{error}</span>
                  <Button
                    onClick={() => void loadConnections()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Try again
                  </Button>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(18rem,0.78fr)_minmax(0,1.4fr)] lg:overflow-hidden">
          <section
            aria-labelledby="connected-integrations-heading"
            className="border-b lg:flex lg:min-h-0 lg:flex-col lg:border-r lg:border-b-0"
          >
            <div className="flex items-center gap-2 border-b px-5 py-4">
              <h2
                className="text-sm font-semibold tracking-tight"
                id="connected-integrations-heading"
              >
                Connected
              </h2>
              {connections && (
                <Badge variant="outline">{connections.length}</Badge>
              )}
              {loading && connections !== null && (
                <LoaderCircle
                  aria-label="Refreshing integrations"
                  className="size-3.5 animate-spin text-muted-foreground"
                />
              )}
            </div>

            <div className="px-4 py-1 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
              {loading && connections === null ? (
                <ul aria-label="Loading connected apps" className="divide-y">
                  {[0, 1, 2].map((index) => (
                    <li
                      className="flex items-center gap-3 px-1 py-4"
                      key={index}
                    >
                      <Skeleton className="size-10 rounded-lg" />
                      <div className="flex flex-1 flex-col gap-1.5">
                        <Skeleton className="h-3.5 w-1/3" />
                        <Skeleton className="h-3 w-2/3" />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : connections && connections.length > 0 ? (
                <ul className="divide-y">
                  {connections.map((connection) => (
                    <ConnectedIntegrationRow
                      connection={connection}
                      key={connection.id}
                      onDisconnected={handleDisconnected}
                    />
                  ))}
                </ul>
              ) : (
                <Empty className="border-0 px-3 py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CableIcon aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>
                      {error
                        ? "Couldn’t load connections"
                        : "Nothing connected yet"}
                    </EmptyTitle>
                    <EmptyDescription>
                      {error
                        ? "Try again to see your connected apps."
                        : "Apps you connect will appear here."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </div>
          </section>

          <section
            aria-labelledby="integration-catalog-heading"
            className="min-w-0 border-t lg:flex lg:min-h-0 lg:flex-col lg:border-t-0"
          >
            <IntegrationCatalog
              connections={connections ?? []}
              connectionsLoading={connections === null}
              enabled={open}
            />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
