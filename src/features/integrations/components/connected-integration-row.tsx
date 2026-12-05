"use client";

import { LoaderCircle, UnplugIcon } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { disconnectConnection } from "@/features/integrations/actions";
import { IntegrationIcon } from "@/features/integrations/components/integration-icon";
import {
  getConnectionStatusBadgeVariant,
  getConnectionStatusDescription,
  getConnectionStatusLabel,
} from "@/features/integrations/connection-status";
import { useStartConnection } from "@/features/integrations/hooks/use-start-connection";
import type { ConnectedIntegration } from "@/features/integrations/schema";

type ConnectedIntegrationRowProps = {
  connection: ConnectedIntegration;
  onDisconnected: (connectionId: string) => void;
};

export function ConnectedIntegrationRow({
  connection,
  onDisconnected,
}: ConnectedIntegrationRowProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const {
    start,
    pendingToolkitSlug,
    error: connectError,
  } = useStartConnection();
  const isActive = connection.status === "ACTIVE";
  const isReconnecting = pendingToolkitSlug === connection.toolkitSlug;
  const error = disconnectError ?? connectError;

  async function onDisconnect() {
    setDisconnectError(null);
    setIsDisconnecting(true);

    try {
      const result = await disconnectConnection(connection.id);

      if (!result.success) {
        setDisconnectError(result.error);
        return;
      }

      setConfirmOpen(false);
      onDisconnected(connection.id);
    } catch {
      setDisconnectError(
        "We couldn’t disconnect this app. Check your connection and try again.",
      );
    } finally {
      setIsDisconnecting(false);
    }
  }

  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex items-center gap-3">
        <IntegrationIcon
          logo={connection.toolkitLogo}
          name={connection.toolkitName}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium">
              {connection.toolkitName}
            </p>
            <Badge variant={getConnectionStatusBadgeVariant(connection.status)}>
              {getConnectionStatusLabel(connection.status)}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {getConnectionStatusDescription(connection.status)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!isActive && (
            <Button
              disabled={isReconnecting}
              onClick={() => void start(connection.toolkitSlug)}
              size="sm"
              type="button"
              variant="outline"
            >
              {isReconnecting ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    data-icon="inline-start"
                  />
                  Reconnecting…
                </>
              ) : (
                "Reconnect"
              )}
            </Button>
          )}

          <AlertDialog
            onOpenChange={(nextOpen) => {
              if (isDisconnecting) {
                return;
              }

              setConfirmOpen(nextOpen);
              if (!nextOpen) {
                setDisconnectError(null);
              }
            }}
            open={confirmOpen}
          >
            <AlertDialogTrigger
              render={
                <Button
                  aria-label={`Disconnect ${connection.toolkitName}`}
                  size="icon-sm"
                  title={`Disconnect ${connection.toolkitName}`}
                  type="button"
                  variant="ghost"
                />
              }
            >
              <UnplugIcon aria-hidden="true" />
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Disconnect {connection.toolkitName}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the app from every bot and deletes its
                  authorization. You can reconnect it later.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {disconnectError && (
                <p role="alert" className="text-sm text-destructive">
                  {disconnectError}
                </p>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isDisconnecting}>
                  Cancel
                </AlertDialogCancel>
                <AlertDialogAction
                  disabled={isDisconnecting}
                  onClick={onDisconnect}
                  type="button"
                  variant="destructive"
                >
                  {isDisconnecting ? (
                    <>
                      <LoaderCircle
                        aria-hidden="true"
                        className="animate-spin"
                        data-icon="inline-start"
                      />
                      Disconnecting…
                    </>
                  ) : (
                    "Disconnect"
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
