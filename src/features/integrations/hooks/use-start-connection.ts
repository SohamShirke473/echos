"use client";

import { useCallback, useState } from "react";
import { startConnection } from "@/features/integrations/actions";

export function useStartConnection() {
  const [pendingToolkitSlug, setPendingToolkitSlug] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function start(toolkitSlug: string) {
    setPendingToolkitSlug(toolkitSlug);
    setError(null);

    try {
      const result = await startConnection(toolkitSlug);

      if (!result.success) {
        setError(result.error);
        return false;
      }

      window.location.assign(result.redirectUrl);
      return true;
    } catch {
      setError(
        "We couldn’t start this connection. Check your connection and try again.",
      );
      return false;
    } finally {
      setPendingToolkitSlug(null);
    }
  }

  const clearError = useCallback(() => setError(null), []);

  return {
    start,
    pendingToolkitSlug,
    error,
    clearError,
  };
}
