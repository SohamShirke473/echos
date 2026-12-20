"use client";

import { Play, RefreshCw, Video, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface RecordingTarget {
  targetId: string;
  events: unknown[];
}

type LoadState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "processing"; attempt: number }
  | { status: "ready"; targets: RecordingTarget[] }
  | { status: "error"; message: string };

const MAX_PROCESSING_ATTEMPTS = 12;
const POLL_INTERVAL_MS = 2500;

export interface BrowserReplayPlayerProps {
  sessionId: string;
  recordingToken?: string | null;
  finalUrl?: string | null;
}

export function BrowserReplayPlayer({
  sessionId,
  recordingToken,
  finalUrl,
}: BrowserReplayPlayerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [loadState, setLoadState] = useState<LoadState>({ status: "idle" });
  const [activeTargetIndex, setActiveTargetIndex] = useState(0);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const isOpenRef = useRef(false);

  const cancelPendingRequest = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const fetchRecording = useCallback(
    async (attempt = 1) => {
      cancelPendingRequest();

      if (!recordingToken) {
        setLoadState({
          status: "error",
          message: "Session recording access token is unavailable.",
        });
        return;
      }

      if (attempt === 1) {
        setLoadState({ status: "loading" });
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await fetch(
          `/api/browser-runs/recordings/${encodeURIComponent(sessionId)}?token=${encodeURIComponent(recordingToken)}`,
          { signal: controller.signal },
        );

        if (!isOpenRef.current || controller.signal.aborted) {
          return;
        }

        if (res.status === 202) {
          if (attempt >= MAX_PROCESSING_ATTEMPTS) {
            setLoadState({
              status: "error",
              message:
                "Recording is still finalizing on Cloudflare. Click Retry in a moment.",
            });
            return;
          }
          setLoadState({ status: "processing", attempt });
          retryTimerRef.current = setTimeout(() => {
            if (isOpenRef.current) {
              void fetchRecording(attempt + 1);
            }
          }, POLL_INTERVAL_MS);
          return;
        }

        const data = (await res.json()) as {
          status?: string;
          targets?: RecordingTarget[];
          error?: string;
        };

        if (!isOpenRef.current || controller.signal.aborted) {
          return;
        }

        if (!res.ok) {
          setLoadState({
            status: "error",
            message: data.error || `Failed to load recording (${res.status})`,
          });
          return;
        }

        if (
          data.status === "ready" &&
          Array.isArray(data.targets) &&
          data.targets.length > 0
        ) {
          setActiveTargetIndex(0);
          setLoadState({ status: "ready", targets: data.targets });
          return;
        }

        setLoadState({
          status: "error",
          message: "No replay events were recorded for this session.",
        });
      } catch (error) {
        if (
          (error instanceof DOMException && error.name === "AbortError") ||
          !isOpenRef.current
        ) {
          return;
        }
        setLoadState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Failed to load session recording.",
        });
      }
    },
    [sessionId, recordingToken, cancelPendingRequest],
  );

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (!isOpen) {
      cancelPendingRequest();
      return;
    }
    if (loadState.status === "idle") {
      void fetchRecording(1);
    }
  }, [isOpen, loadState.status, fetchRecording, cancelPendingRequest]);

  useEffect(() => {
    return () => {
      isOpenRef.current = false;
      cancelPendingRequest();
    };
  }, [cancelPendingRequest]);

  useEffect(() => {
    if (!isOpen || loadState.status !== "ready") return;
    const container = playerContainerRef.current;
    const target = loadState.targets[activeTargetIndex];
    if (!container || !target) return;

    let disposed = false;
    let playerInstance: { $destroy?: () => void } | null = null;

    const mount = async () => {
      const [{ default: RrwebPlayer }] = await Promise.all([
        import("rrweb-player"),
        import("rrweb-player/dist/style.css"),
      ]);

      if (disposed || !container) return;

      container.innerHTML = "";
      const width = Math.max(320, Math.min(container.clientWidth || 640, 760));
      const height = Math.round((width * 9) / 16);

      playerInstance = new RrwebPlayer({
        target: container,
        props: {
          // biome-ignore lint/suspicious/noExplicitAny: rrweb-player expects rrweb eventWithTime[]
          events: target.events as any,
          width,
          height,
          autoPlay: true,
          showController: true,
          speedOption: [1, 2, 4],
        },
      }) as unknown as { $destroy?: () => void };
    };

    void mount();

    return () => {
      disposed = true;
      playerInstance?.$destroy?.();
      if (container) {
        container.innerHTML = "";
      }
    };
  }, [isOpen, loadState, activeTargetIndex]);

  if (!isOpen) {
    return (
      <div className="mb-2 flex items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2">
        <Video className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground">
            Browser Session Recording
          </p>
          {finalUrl && (
            <p className="truncate text-[11px] text-muted-foreground">
              {finalUrl}
            </p>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-7 gap-1.5 px-2.5 text-xs"
          onClick={() => setIsOpen(true)}
        >
          <Play className="size-3" />
          Watch Replay
        </Button>
      </div>
    );
  }

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-border/60 bg-muted/30">
      <div className="flex items-center justify-between gap-2 border-b border-border/50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Video className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-xs font-medium text-foreground">
            Session Replay
          </span>
          {loadState.status === "ready" && loadState.targets.length > 1 && (
            <div className="flex items-center gap-1">
              {loadState.targets.map((target, idx) => (
                <button
                  key={target.targetId}
                  type="button"
                  onClick={() => setActiveTargetIndex(idx)}
                  className={`rounded-md px-1.5 py-0.5 text-[11px] transition-colors ${
                    idx === activeTargetIndex
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tab {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-6"
          onClick={() => setIsOpen(false)}
          aria-label="Close session replay"
        >
          <X className="size-3.5" />
        </Button>
      </div>

      <div className="p-2">
        {(loadState.status === "loading" ||
          loadState.status === "processing") && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
            <Spinner className="size-3.5" />
            <span>
              {loadState.status === "processing"
                ? "Finalizing browser recording on Cloudflare..."
                : "Loading session replay..."}
            </span>
          </div>
        )}

        {loadState.status === "error" && (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
            <p className="max-w-sm text-xs text-muted-foreground">
              {loadState.message}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1.5 px-2.5 text-xs"
              onClick={() => void fetchRecording(1)}
            >
              <RefreshCw className="size-3" />
              Retry
            </Button>
          </div>
        )}

        {loadState.status === "ready" && (
          <div
            ref={playerContainerRef}
            className="flex w-full justify-center overflow-x-auto rounded-lg bg-background"
          />
        )}
      </div>
    </div>
  );
}
