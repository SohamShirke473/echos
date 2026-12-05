"use client";

import { LoaderCircle, Search } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  getBotConnectionAccessAction,
  setBotConnectionAccessAction,
} from "@/features/integrations/actions";
import { IntegrationIcon } from "@/features/integrations/components/integration-icon";
import type { BotConnectionAccess } from "@/features/integrations/schema";

type BotAppAccessProps = {
  botId: string;
  open: boolean;
};

type ConnectionFilter = "all" | "enabled" | "attention";

export function BotAppAccess({ botId, open }: BotAppAccessProps) {
  const [connections, setConnections] = useState<BotConnectionAccess[] | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [pendingConnectionId, setPendingConnectionId] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ConnectionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const requestAccess = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getBotConnectionAccessAction(botId);

      if (result.success) {
        setConnections(result.connections);
      } else {
        setError(result.error);
      }
    } catch {
      setError("We couldn’t load this bot’s app access. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [botId]);

  useEffect(() => {
    if (!open) {
      return;
    }

    void requestAccess();
  }, [open, requestAccess]);

  async function toggleConnection(connectionId: string, enabled: boolean) {
    setPendingConnectionId(connectionId);
    setError(null);

    try {
      const result = await setBotConnectionAccessAction({
        botId,
        connectionId,
        enabled,
      });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setConnections((current) =>
        current
          ? current.map((connection) =>
              connection.id === connectionId
                ? { ...connection, enabled }
                : connection,
            )
          : current,
      );
    } catch {
      setError(
        "We couldn’t update app access. Check your connection and try again.",
      );
    } finally {
      setPendingConnectionId(null);
    }
  }

  const connectionCounts = useMemo(() => {
    if (!connections) {
      return { all: 0, enabled: 0, attention: 0 };
    }

    return {
      all: connections.length,
      enabled: connections.filter((connection) => connection.enabled).length,
      attention: connections.filter(
        (connection) => connection.status !== "ACTIVE",
      ).length,
    };
  }, [connections]);

  const visibleConnections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return (connections ?? []).filter((connection) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "enabled" && connection.enabled) ||
        (filter === "attention" && connection.status !== "ACTIVE");
      const matchesQuery =
        !query ||
        `${connection.toolkitName} ${connection.toolkitSlug}`
          .toLowerCase()
          .includes(query);

      return matchesFilter && matchesQuery;
    });
  }, [connections, filter, searchQuery]);

  const filters: Array<{
    id: ConnectionFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: connectionCounts.all },
    { id: "enabled", label: "Enabled", count: connectionCounts.enabled },
    {
      id: "attention",
      label: "Needs attention",
      count: connectionCounts.attention,
    },
  ];

  return (
    <section
      aria-labelledby="bot-app-access-heading"
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium" id="bot-app-access-heading">
            App access
          </h3>
          <p className="text-sm text-muted-foreground">
            Choose which connected apps this bot can use. Bots can’t use
            anything you haven’t enabled here.
          </p>
        </div>
        {connections && connections.length > 0 && (
          <p className="shrink-0 text-sm text-muted-foreground sm:pt-0.5">
            {connectionCounts.enabled} of {connectionCounts.all} enabled
          </p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>App access unavailable</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>{error}</span>
            <Button
              onClick={() => void requestAccess()}
              size="sm"
              type="button"
              variant="outline"
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {loading && !connections ? (
        <div
          aria-busy="true"
          aria-live="polite"
          className="max-h-64 overflow-hidden rounded-xl border p-4"
        >
          <span className="sr-only">Loading connected apps…</span>
          <div aria-hidden="true" className="flex flex-col gap-3">
            {[0, 1, 2].map((index) => (
              <div className="flex items-center gap-3" key={index}>
                <Skeleton className="size-9 rounded-lg" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <Skeleton className="h-3.5 w-1/3" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="h-4.5 w-8 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      ) : connections === null ? null : connections.length === 0 ? (
        <div className="rounded-xl border border-dashed p-4">
          <p className="text-sm text-muted-foreground">
            You haven’t connected any apps yet.
          </p>
          <Button
            className="mt-3"
            render={<Link href="/dashboard/integrations" />}
            size="sm"
            variant="outline"
          >
            Connect apps
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label="Search connected apps"
                className="pl-9"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search apps"
                type="search"
                value={searchQuery}
              />
            </div>
            <fieldset className="flex flex-wrap gap-1">
              <legend className="sr-only">Filter connected apps</legend>
              {filters.map((option) => (
                <Button
                  key={option.id}
                  aria-pressed={filter === option.id}
                  onClick={() => setFilter(option.id)}
                  size="sm"
                  type="button"
                  variant={filter === option.id ? "secondary" : "ghost"}
                >
                  {option.label}
                  <span className="text-muted-foreground">{option.count}</span>
                </Button>
              ))}
            </fieldset>
          </div>

          {visibleConnections.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              No apps match this search and filter. Try changing either one.
            </p>
          ) : (
            <ul
              aria-label="Connected apps"
              className="max-h-64 overflow-y-auto rounded-xl border px-3"
            >
              {visibleConnections.map((connection) => {
                const isActive = connection.status === "ACTIVE";
                const isPending = pendingConnectionId === connection.id;
                const disabled =
                  pendingConnectionId !== null ||
                  (!isActive && !connection.enabled);

                return (
                  <li
                    key={connection.id}
                    className="border-b py-3 last:border-b-0"
                  >
                    <Field className="items-center" orientation="horizontal">
                      <IntegrationIcon
                        className="size-9 rounded-lg"
                        logo={connection.toolkitLogo}
                        name={connection.toolkitName}
                      />
                      <FieldContent>
                        <FieldTitle>
                          {connection.toolkitName}
                          {isPending && (
                            <LoaderCircle
                              aria-hidden="true"
                              className="size-3 animate-spin text-muted-foreground"
                            />
                          )}
                        </FieldTitle>
                        <FieldDescription>
                          {isActive ? (
                            connection.enabled ? (
                              "This bot can use this app."
                            ) : (
                              "Enable to let this bot use this app."
                            )
                          ) : (
                            <>
                              Reconnect in{" "}
                              <Link
                                className="underline underline-offset-4 hover:text-foreground"
                                href="/dashboard/integrations"
                              >
                                Integrations
                              </Link>{" "}
                              to enable access.
                            </>
                          )}
                        </FieldDescription>
                      </FieldContent>
                      <Switch
                        aria-label={`Allow this bot to use ${connection.toolkitName}`}
                        checked={connection.enabled}
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                          void toggleConnection(connection.id, checked)
                        }
                      />
                    </Field>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
