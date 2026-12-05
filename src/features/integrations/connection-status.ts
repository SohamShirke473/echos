import type { ConnectionStatus } from "@/db/schema";

const connectionStatusLabels: Record<ConnectionStatus, string> = {
  INITIALIZING: "Preparing",
  INITIATED: "Pending",
  ACTIVE: "Connected",
  FAILED: "Failed",
  EXPIRED: "Expired",
  INACTIVE: "Inactive",
  REVOKED: "Revoked",
};

const connectionStatusDescriptions: Record<ConnectionStatus, string> = {
  INITIALIZING: "This app is still being set up.",
  INITIATED: "Finish authorizing this app to start using it.",
  ACTIVE: "Ready to use with the bots you choose.",
  FAILED: "The last connection attempt didn’t finish. Reconnect to try again.",
  EXPIRED: "This authorization expired. Reconnect to restore access.",
  INACTIVE: "This connection is inactive. Reconnect to restore access.",
  REVOKED: "Access to this app was revoked. Reconnect to restore access.",
};

export function getConnectionStatusLabel(status: ConnectionStatus): string {
  return connectionStatusLabels[status];
}

export function getConnectionStatusDescription(
  status: ConnectionStatus,
): string {
  return connectionStatusDescriptions[status];
}

export function getConnectionStatusBadgeVariant(
  status: ConnectionStatus,
): "secondary" | "outline" | "destructive" {
  if (status === "ACTIVE") {
    return "secondary";
  }

  if (status === "FAILED" || status === "EXPIRED" || status === "REVOKED") {
    return "destructive";
  }

  return "outline";
}
