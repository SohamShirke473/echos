"use client";

import { LoaderCircle, SearchIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { getIntegrationCatalogAction } from "@/features/integrations/actions";
import { IntegrationIcon } from "@/features/integrations/components/integration-icon";
import { useStartConnection } from "@/features/integrations/hooks/use-start-connection";
import type {
  ConnectedIntegration,
  IntegrationCatalogItem,
} from "@/features/integrations/schema";

type IntegrationCatalogProps = {
  connections: ConnectedIntegration[];
  connectionsLoading: boolean;
  enabled: boolean;
};

export function IntegrationCatalog({
  connections,
  connectionsLoading,
  enabled,
}: IntegrationCatalogProps) {
  const [catalog, setCatalog] = useState<IntegrationCatalogItem[] | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const { start, pendingToolkitSlug, error, clearError } = useStartConnection();

  const requestCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);

    try {
      const result = await getIntegrationCatalogAction();

      if (result.success) {
        setCatalog(result.items);
      } else {
        setCatalogError(result.error);
      }
    } catch {
      setCatalogError(
        "We couldn’t load the integration catalog. Please try again.",
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setQuery("");
      clearError();
      return;
    }

    if (catalog === null) {
      void requestCatalog();
    }
  }, [enabled, catalog, requestCatalog, clearError]);

  const connectionsBySlug = useMemo(
    () =>
      new Map(
        connections.map((connection) => [connection.toolkitSlug, connection]),
      ),
    [connections],
  );

  const filteredCatalog = useMemo(() => {
    const items = catalog ?? [];
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return items;
    }

    return items.filter((item) =>
      `${item.name} ${item.slug} ${item.description ?? ""}`
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [catalog, query]);

  const isConnecting = pendingToolkitSlug !== null;

  return (
    <div className="flex flex-col lg:min-h-0 lg:flex-1">
      <div className="border-b px-5 py-4">
        <h2
          className="mb-3 text-sm font-semibold tracking-tight"
          id="integration-catalog-heading"
        >
          Search apps
        </h2>
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label="Search integrations"
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search integrations"
            type="search"
            value={query}
          />
        </InputGroup>
      </div>

      {error && (
        <Alert className="mx-4 mt-3" variant="destructive">
          <AlertTitle>Connection didn’t start</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {catalogError && (
        <div className="p-4">
          <Alert variant="destructive">
            <AlertTitle>Couldn’t load integrations</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <span>{catalogError}</span>
              <Button
                onClick={() => void requestCatalog()}
                size="sm"
                type="button"
                variant="outline"
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      )}

      <div className="p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {loadingCatalog ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((index) => (
              <li
                className="flex min-h-36 flex-col justify-between gap-3 rounded-xl border p-3"
                key={index}
              >
                <div className="flex items-start gap-3">
                  <Skeleton className="size-11 rounded-xl" />
                  <div className="flex flex-1 flex-col gap-2 pt-1">
                    <Skeleton className="h-3.5 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
                <Skeleton className="ml-auto h-8 w-20" />
              </li>
            ))}
          </ul>
        ) : catalogError ? null : catalog && catalog.length === 0 ? (
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyTitle>No integrations available</EmptyTitle>
              <EmptyDescription>
                There aren’t any apps available to connect right now.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : filteredCatalog.length > 0 ? (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {filteredCatalog.map((item) => {
              const connection = connectionsBySlug.get(item.slug);
              const isConnected = connection?.status === "ACTIVE";
              const isPending = pendingToolkitSlug === item.slug;

              return (
                <li
                  className="flex min-h-36 min-w-0 flex-col justify-between gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted/50"
                  key={item.slug}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <IntegrationIcon
                      className="size-11 rounded-xl"
                      logo={item.logo}
                      name={item.name}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {item.name}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {item.description ??
                          `Connect ${item.name} to your bots.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    {isConnected ? (
                      <Badge variant="secondary">Connected</Badge>
                    ) : (
                      <Button
                        disabled={isConnecting || connectionsLoading}
                        onClick={() => void start(item.slug)}
                        size="sm"
                        type="button"
                        variant={connection ? "outline" : "default"}
                      >
                        {isPending ? (
                          <>
                            <LoaderCircle
                              aria-hidden="true"
                              className="animate-spin"
                              data-icon="inline-start"
                            />
                            Connecting…
                          </>
                        ) : connection ? (
                          "Reconnect"
                        ) : (
                          "Connect"
                        )}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty className="border-0">
            <EmptyHeader>
              <EmptyTitle>No apps found</EmptyTitle>
              <EmptyDescription>
                Try a different name, such as Gmail or Notion.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </div>
  );
}
