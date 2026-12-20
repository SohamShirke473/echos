"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  UiGenerationOptions,
  UiGenerationRun,
} from "@/lib/ui-generation/ui-generation";

export function useUiGeneration<T extends HTMLElement>(
  options: UiGenerationOptions = {},
  { playOnMount = true }: { playOnMount?: boolean } = {},
) {
  const ref = useRef<T | null>(null);
  const runRef = useRef<UiGenerationRun | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const play = useCallback(async () => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;

    runRef.current?.cancel();
    setIsPlaying(true);

    try {
      await document.fonts.ready;
      const mod = await import("@/lib/ui-generation/ui-generation.js");
      if (!ref.current) return;

      const run = mod.generate(ref.current, {
        ...optionsRef.current,
        onDone: (node) => {
          setIsPlaying(false);
          optionsRef.current.onDone?.(node);
        },
      });
      runRef.current = run;
      await run.finished;
      setIsPlaying(false);
    } catch {
      setIsPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (!playOnMount) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void play();
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      runRef.current?.cancel();
    };
  }, [play, playOnMount]);

  return { ref, replay: play, isPlaying };
}
