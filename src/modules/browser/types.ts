export interface CloudflareBrowserSession {
  provider: "cloudflare";
  sessionId: string;
  cdpUrl: string;
  keepAliveMs: number;
}

export interface BrowserAgentTaskInput {
  task: string;
  startUrl?: string;
  maxSteps?: number;
}

export interface BrowserScreenshot {
  url: string;
  caption?: string;
  imageDataUrl: string;
}

export interface BrowserAgentTaskResult {
  summary: string;
  finalUrl: string | null;
  stepsUsed: number;
  sessionId: string | null;
  screenshots: BrowserScreenshot[];
}

export interface CloudflareRecordingTarget {
  targetId: string;
  events: unknown[];
}

export type CloudflareSessionRecordingResult =
  | { status: "processing"; sessionId: string }
  | {
      status: "ready";
      sessionId: string;
      targets: CloudflareRecordingTarget[];
    };
