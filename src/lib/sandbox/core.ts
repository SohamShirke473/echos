import path from "node:path";
import { z } from "zod";

export type SandboxProviderId = "e2b";
export type SandboxSessionState = "running" | "paused" | "destroyed";

export type SandboxCapabilities = {
  desktop: boolean;
};

export type SandboxSession = {
  /** Opaque provider session handle. Callers must not inspect its format. */
  id: string;
  state: SandboxSessionState;
  capabilities: SandboxCapabilities;
  workspaceRoot: string;
  expiresAt: Date | null;
};

export type CreateOrResumeSandboxInput = {
  chatId: string;
  sessionId?: string;
  desktop?: boolean;
  timeoutMs?: number;
};

export type RunCommandInput = {
  command: string;
  workingDirectory?: string;
  timeoutMs?: number;
  maxOutputBytes?: number;
};

export type CommandResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
};

export type ReadFileInput = {
  path: string;
  encoding?: "utf8" | "bytes";
};

export type ReadFileResult =
  | { encoding: "utf8"; content: string }
  | { encoding: "bytes"; content: Uint8Array };

export type WriteFileInput = {
  path: string;
  content: string | Uint8Array;
};

export type SandboxFileEntry = {
  path: string;
  name: string;
  kind: "file" | "directory" | "symlink";
  size: number;
};

export type ListFilesInput = {
  path?: string;
  recursive?: boolean;
};

export type ClickInput = {
  x: number;
  y: number;
  button?: "left" | "right" | "middle";
  clickCount?: 1 | 2;
};

export type MoveMouseInput = { x: number; y: number };

export type ScrollInput = {
  direction: "up" | "down";
  amount: number;
};

export type TypeTextInput = { text: string };
export type PressKeyInput = { keys: string[] };

export type ScreenCapture = {
  contentType: "image/png";
  bytes: Uint8Array;
};

export interface SandboxProvider {
  createOrResumeSession(
    input: CreateOrResumeSandboxInput,
  ): Promise<SandboxSession>;
  pauseSession(sessionId: string): Promise<SandboxSession>;
  destroySession(sessionId: string): Promise<void>;

  runCommand(sessionId: string, input: RunCommandInput): Promise<CommandResult>;
  readFile(sessionId: string, input: ReadFileInput): Promise<ReadFileResult>;
  writeFile(sessionId: string, input: WriteFileInput): Promise<void>;
  listFiles(
    sessionId: string,
    input?: ListFilesInput,
  ): Promise<SandboxFileEntry[]>;

  click(sessionId: string, input: ClickInput): Promise<void>;
  moveMouse(sessionId: string, input: MoveMouseInput): Promise<void>;
  scroll(sessionId: string, input: ScrollInput): Promise<void>;
  typeText(sessionId: string, input: TypeTextInput): Promise<void>;
  pressKey(sessionId: string, input: PressKeyInput): Promise<void>;
  captureScreen(sessionId: string): Promise<ScreenCapture>;
}

export type SandboxErrorCode =
  | "not_found"
  | "not_running"
  | "timeout"
  | "invalid_input"
  | "provider_unavailable"
  | "unsupported_operation"
  | "unknown";

export class SandboxError extends Error {
  readonly name = "SandboxError";

  constructor(
    readonly code: SandboxErrorCode,
    message: string,
    readonly retryable = false,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export function normalizeSandboxError(error: unknown): SandboxError {
  if (error instanceof SandboxError) return error;

  const cause = error instanceof Error ? error : undefined;
  const name = cause?.name ?? "";
  const statusCode =
    typeof error === "object" && error !== null && "statusCode" in error
      ? error.statusCode
      : undefined;
  const message = cause?.message ?? "Sandbox operation failed";

  if (name === "TimeoutError" || name === "AbortError") {
    return new SandboxError("timeout", message, true, { cause: error });
  }
  if (name === "InvalidArgumentError" || statusCode === 400) {
    return new SandboxError("invalid_input", message, false, { cause: error });
  }
  if (
    name === "SandboxNotFoundError" ||
    name === "NotFoundError" ||
    statusCode === 404
  ) {
    return new SandboxError("not_found", message, false, { cause: error });
  }
  if (name === "SandboxNotRunningError") {
    return new SandboxError("not_running", message, true, { cause: error });
  }
  if (
    name === "AuthenticationError" ||
    name === "RateLimitError" ||
    name === "ServiceBusyError" ||
    (typeof statusCode === "number" && statusCode >= 500)
  ) {
    return new SandboxError("provider_unavailable", message, true, {
      cause: error,
    });
  }

  return new SandboxError("unknown", message, false, { cause: error });
}

export async function withNormalizedSandboxErrors<T>(
  operation: () => Promise<T>,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw normalizeSandboxError(error);
  }
}

export function resolveWorkspacePath(root: string, input = "."): string {
  if (input.includes("\0")) {
    throw new SandboxError("invalid_input", "Paths cannot contain null bytes");
  }

  const resolvedRoot = path.posix.resolve(root);
  const resolvedPath = path.posix.resolve(resolvedRoot, input);
  if (
    resolvedPath !== resolvedRoot &&
    !resolvedPath.startsWith(`${resolvedRoot}/`)
  ) {
    throw new SandboxError(
      "invalid_input",
      "Path must stay inside the sandbox workspace",
    );
  }

  return resolvedPath;
}

export function toWorkspaceRelativePath(root: string, input: string): string {
  const relative = path.posix.relative(root, input);
  return relative || ".";
}

export const SANDBOX_IDLE_TIMEOUT_MS = 5 * 60 * 1000;
export const SANDBOX_IDLE_REAPER_INTERVAL_MS = 60 * 1000;
export const SANDBOX_IDLE_PAUSE_MS =
  SANDBOX_IDLE_TIMEOUT_MS - SANDBOX_IDLE_REAPER_INTERVAL_MS;
export const SANDBOX_PAUSED_RETENTION_MS = 60 * 60 * 1000;

export type LifecycleCandidate = {
  state: string;
  lastUsedAt: Date;
  expiresAt: Date | null;
};

export type SandboxLifecycleAction = "pause" | "destroy" | "keep";

export function getSandboxLifecycleAction(
  session: LifecycleCandidate,
  now: Date,
): SandboxLifecycleAction {
  if (session.state !== "running" && session.state !== "paused") return "keep";

  if (session.state === "paused") {
    return session.expiresAt !== null && session.expiresAt <= now
      ? "destroy"
      : "keep";
  }

  if (session.expiresAt !== null && session.expiresAt <= now) {
    return "pause";
  }

  if (session.lastUsedAt.getTime() <= now.getTime() - SANDBOX_IDLE_PAUSE_MS) {
    return "pause";
  }

  return "keep";
}

function normalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeJsonValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, normalizeJsonValue(entry)]),
    );
  }
  return value;
}

export function stableJsonStringify(value: unknown): string {
  return JSON.stringify(normalizeJsonValue(value)) ?? "undefined";
}

export const sandboxToolSchemas = {
  prepare: z.object({
    desktop: z
      .boolean()
      .default(false)
      .describe(
        "Set true only if this task needs a graphical desktop, mouse, keyboard, or screen interaction.",
      ),
  }),
  runCommand: z.object({
    command: z.string().trim().min(1).max(8_192),
    workingDirectory: z.string().max(1_024).optional(),
  }),
  readFile: z.object({ path: z.string().min(1).max(1_024) }),
  writeFile: z.object({
    path: z.string().min(1).max(1_024),
    content: z.string().max(128 * 1024),
  }),
  listFiles: z.object({
    path: z.string().max(1_024).optional(),
    recursive: z.boolean().default(false),
  }),
  click: z.object({
    x: z.number().int().min(0).max(1_023),
    y: z.number().int().min(0).max(767),
    button: z.enum(["left", "right", "middle"]).default("left"),
    clickCount: z.union([z.literal(1), z.literal(2)]).default(1),
  }),
  moveMouse: z.object({
    x: z.number().int().min(0).max(1_023),
    y: z.number().int().min(0).max(767),
  }),
  scroll: z.object({
    direction: z.enum(["up", "down"]),
    amount: z.number().int().min(1).max(2_000),
  }),
  typeText: z.object({ text: z.string().max(10_000) }),
  pressKey: z.object({
    keys: z
      .array(z.string().regex(/^[A-Za-z0-9_+-]{1,24}$/))
      .min(1)
      .max(4),
  }),
  viewScreen: z.object({}),
  captureScreenshot: z.object({}),
  publishFile: z.object({
    path: z.string().min(1).max(1_024),
    filename: z.string().max(180).optional(),
  }),
};

export type SandboxOperation =
  | "prepare"
  | "run_command"
  | "read_file"
  | "write_file"
  | "list_files"
  | "click"
  | "move_mouse"
  | "scroll"
  | "type_text"
  | "press_key"
  | "view_screen"
  | "capture_screenshot"
  | "publish_file";

export const sandboxOperationInputs = {
  prepare: sandboxToolSchemas.prepare,
  run_command: sandboxToolSchemas.runCommand,
  read_file: sandboxToolSchemas.readFile,
  write_file: sandboxToolSchemas.writeFile,
  list_files: sandboxToolSchemas.listFiles,
  click: sandboxToolSchemas.click,
  move_mouse: sandboxToolSchemas.moveMouse,
  scroll: sandboxToolSchemas.scroll,
  type_text: sandboxToolSchemas.typeText,
  press_key: sandboxToolSchemas.pressKey,
  view_screen: z.object({}),
  capture_screenshot: z.object({}),
  publish_file: sandboxToolSchemas.publishFile,
} satisfies Record<SandboxOperation, z.ZodType>;
