import "server-only";

import { createHash } from "node:crypto";
import { Sandbox as DesktopSandbox } from "@e2b/desktop";
import { Sandbox as BaseSandbox } from "e2b";
import {
  type ClickInput,
  type CommandResult,
  type CreateOrResumeSandboxInput,
  type ListFilesInput,
  type MoveMouseInput,
  type PressKeyInput,
  type ReadFileInput,
  type ReadFileResult,
  type RunCommandInput,
  resolveWorkspacePath,
  SANDBOX_IDLE_TIMEOUT_MS,
  SANDBOX_PAUSED_RETENTION_MS,
  SandboxError,
  type SandboxFileEntry,
  type SandboxProvider,
  type SandboxSession,
  type ScrollInput,
  type TypeTextInput,
  toWorkspaceRelativePath,
  type WriteFileInput,
  withNormalizedSandboxErrors,
} from "../core";

const DEFAULT_WORKSPACE_ROOT = "/home/user/workspace";
const DEFAULT_TIMEOUT_MS = SANDBOX_IDLE_TIMEOUT_MS;
const DEFAULT_COMMAND_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_OUTPUT_BYTES = 16_384;
const MAX_WORKSPACE_BYTES = 512 * 1024 * 1024;
const MAX_WORKSPACE_FILES = 10_000;
const SCREEN_RESOLUTION: [number, number] = [1024, 768];

type E2BProviderOptions = {
  apiKey?: string;
  workspaceRoot?: string;
  timeoutMs?: number;
  allowInternetAccess?: boolean;
};

type E2BSandbox = InstanceType<typeof BaseSandbox>;
type E2BDesktopSandbox = InstanceType<typeof DesktopSandbox>;

export class E2BSandboxProvider implements SandboxProvider {
  private readonly apiKey?: string;
  private readonly workspaceRoot: string;
  private readonly timeoutMs: number;
  private readonly allowInternetAccess: boolean;

  constructor(options: E2BProviderOptions = {}) {
    this.apiKey = options.apiKey;
    this.workspaceRoot = options.workspaceRoot ?? DEFAULT_WORKSPACE_ROOT;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.allowInternetAccess = options.allowInternetAccess ?? false;
  }

  async createOrResumeSession(
    input: CreateOrResumeSandboxInput,
  ): Promise<SandboxSession> {
    return withNormalizedSandboxErrors(async () => {
      if (input.sessionId) {
        const info = await BaseSandbox.getInfo(input.sessionId, {
          apiKey: this.apiKey,
        });
        const expectedChatHash = this.hashChatId(input.chatId);
        if (info.metadata.chatHash !== expectedChatHash) {
          throw new SandboxError(
            "not_found",
            "Sandbox session does not belong to this chat",
          );
        }

        const hasDesktop = info.metadata.desktop === "true";
        if (input.desktop && !hasDesktop) {
          throw new SandboxError(
            "unsupported_operation",
            "This session was created without desktop support",
          );
        }

        const sandbox = hasDesktop
          ? await DesktopSandbox.connect(input.sessionId, {
              apiKey: this.apiKey,
              timeoutMs: input.timeoutMs,
            })
          : await BaseSandbox.connect(input.sessionId, {
              apiKey: this.apiKey,
              timeoutMs: input.timeoutMs,
            });

        if (info.lifecycle?.onTimeout === "pause") {
          await sandbox.setTimeout(input.timeoutMs ?? this.timeoutMs);
        }
        await sandbox.setPausedRetention(SANDBOX_PAUSED_RETENTION_MS);

        const resumedInfo = await BaseSandbox.getInfo(input.sessionId, {
          apiKey: this.apiKey,
        });
        return this.toSession(input.sessionId, resumedInfo);
      }

      const chatHash = this.hashChatId(input.chatId);
      const commonOptions = {
        apiKey: this.apiKey,
        timeoutMs: input.timeoutMs ?? this.timeoutMs,
        idempotencyKey: `chat-${chatHash}`,
        metadata: { chatHash, desktop: String(input.desktop ?? false) },
        allowInternetAccess: this.allowInternetAccess,
        lifecycle: {
          onTimeout: "pause" as const,
          autoResume: false,
          pausedRetentionMs: SANDBOX_PAUSED_RETENTION_MS,
        },
      };
      const sandbox = input.desktop
        ? await DesktopSandbox.create({
            ...commonOptions,
            resolution: SCREEN_RESOLUTION,
          })
        : await BaseSandbox.create(commonOptions);

      await sandbox.files.makeDir(this.workspaceRoot);
      const info = await BaseSandbox.getInfo(sandbox.sandboxId, {
        apiKey: this.apiKey,
      });
      return this.toSession(sandbox.sandboxId, info);
    });
  }

  async pauseSession(sessionId: string): Promise<SandboxSession> {
    return withNormalizedSandboxErrors(async () => {
      await BaseSandbox.setPausedRetention(
        sessionId,
        SANDBOX_PAUSED_RETENTION_MS,
        { apiKey: this.apiKey },
      );
      const current = await BaseSandbox.getInfo(sessionId, {
        apiKey: this.apiKey,
      });
      if (current.state !== "paused") {
        await BaseSandbox.pause(sessionId, { apiKey: this.apiKey });
      }
      const info = await BaseSandbox.getInfo(sessionId, {
        apiKey: this.apiKey,
      });
      return this.toSession(sessionId, info);
    });
  }

  async destroySession(sessionId: string): Promise<void> {
    return withNormalizedSandboxErrors(async () => {
      await BaseSandbox.kill(sessionId, { apiKey: this.apiKey });
    });
  }

  async runCommand(
    sessionId: string,
    input: RunCommandInput,
  ): Promise<CommandResult> {
    return this.withSandbox(sessionId, async (sandbox) => {
      if (input.command.trim() === "") {
        throw new SandboxError("invalid_input", "Command cannot be empty");
      }
      const timeoutMs = input.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
      const maxOutputBytes = input.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
      if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new SandboxError(
          "invalid_input",
          "Command timeout must be positive",
        );
      }
      if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 0) {
        throw new SandboxError(
          "invalid_input",
          "Maximum output size must be a non-negative integer",
        );
      }

      let stdout = "";
      let stderr = "";
      let remainingBytes = maxOutputBytes;
      let truncated = false;
      const append = (current: string, chunk: string) => {
        const encoded = new TextEncoder().encode(chunk);
        if (encoded.byteLength > remainingBytes) truncated = true;
        const accepted = encoded.slice(0, remainingBytes);
        remainingBytes -= accepted.byteLength;
        return current + new TextDecoder().decode(accepted);
      };

      await this.assertWorkspaceBudget(sandbox);
      let result: Awaited<ReturnType<typeof sandbox.commands.run>>;
      try {
        result = await sandbox.commands.run(input.command, {
          cwd: resolveWorkspacePath(
            this.workspaceRoot,
            input.workingDirectory ?? ".",
          ),
          timeoutMs,
          retainOutput: false,
          onStdout: (chunk) => {
            stdout = append(stdout, chunk);
          },
          onStderr: (chunk) => {
            stderr = append(stderr, chunk);
          },
        });
      } finally {
        await this.assertWorkspaceBudget(sandbox);
      }

      return { exitCode: result.exitCode, stdout, stderr, truncated };
    });
  }

  async readFile(
    sessionId: string,
    input: ReadFileInput,
  ): Promise<ReadFileResult> {
    return this.withSandbox(sessionId, async (sandbox) => {
      const filePath = resolveWorkspacePath(this.workspaceRoot, input.path);
      if (input.encoding === "bytes") {
        return {
          encoding: "bytes",
          content: await sandbox.files.read(filePath, { format: "bytes" }),
        };
      }
      return {
        encoding: "utf8",
        content: await sandbox.files.read(filePath),
      };
    });
  }

  async writeFile(sessionId: string, input: WriteFileInput): Promise<void> {
    return this.withSandbox(sessionId, async (sandbox) => {
      const filePath = resolveWorkspacePath(this.workspaceRoot, input.path);
      await this.assertWorkspaceBudget(
        sandbox,
        input.content instanceof Uint8Array
          ? input.content.byteLength
          : new TextEncoder().encode(input.content).byteLength,
      );
      await sandbox.files.write(filePath, input.content);
      await this.assertWorkspaceBudget(sandbox);
    });
  }

  async listFiles(
    sessionId: string,
    input: ListFilesInput = {},
  ): Promise<SandboxFileEntry[]> {
    return this.withSandbox(sessionId, async (sandbox) => {
      const directory = resolveWorkspacePath(this.workspaceRoot, input.path);
      const entries = await sandbox.files.list(directory, {
        depth: input.recursive ? 20 : 1,
      });
      return entries.map((entry) => ({
        path: toWorkspaceRelativePath(this.workspaceRoot, entry.path),
        name: entry.name,
        kind:
          entry.type === "dir"
            ? "directory"
            : entry.type === "symlink"
              ? "symlink"
              : "file",
        size: entry.size,
      }));
    });
  }

  async click(sessionId: string, input: ClickInput): Promise<void> {
    return this.withDesktop(sessionId, async (sandbox) => {
      await this.validateCoordinates(sandbox, input.x, input.y);
      const button = input.button ?? "left";
      const clickCount = input.clickCount ?? 1;
      if (clickCount === 2 && button !== "left") {
        throw new SandboxError(
          "invalid_input",
          "Double-click is supported only with the left mouse button",
        );
      }

      if (clickCount === 2) {
        await sandbox.doubleClick(input.x, input.y);
      } else if (button === "right") {
        await sandbox.rightClick(input.x, input.y);
      } else if (button === "middle") {
        await sandbox.middleClick(input.x, input.y);
      } else {
        await sandbox.leftClick(input.x, input.y);
      }
    });
  }

  async moveMouse(sessionId: string, input: MoveMouseInput): Promise<void> {
    return this.withDesktop(sessionId, async (sandbox) => {
      await this.validateCoordinates(sandbox, input.x, input.y);
      await sandbox.moveMouse(input.x, input.y);
    });
  }

  async scroll(sessionId: string, input: ScrollInput): Promise<void> {
    return this.withDesktop(sessionId, async (sandbox) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        throw new SandboxError(
          "invalid_input",
          "Scroll amount must be positive",
        );
      }
      await sandbox.scroll(input.direction, input.amount);
    });
  }

  async typeText(sessionId: string, input: TypeTextInput): Promise<void> {
    return this.withDesktop(sessionId, async (sandbox) => {
      await sandbox.write(input.text);
    });
  }

  async pressKey(sessionId: string, input: PressKeyInput): Promise<void> {
    return this.withDesktop(sessionId, async (sandbox) => {
      if (
        input.keys.length === 0 ||
        input.keys.some((key) => key.trim() === "")
      ) {
        throw new SandboxError(
          "invalid_input",
          "At least one non-empty key is required",
        );
      }
      await sandbox.press(input.keys);
    });
  }

  async captureScreen(sessionId: string) {
    return this.withDesktop(sessionId, async (sandbox) => ({
      contentType: "image/png" as const,
      bytes: await sandbox.screenshot("bytes"),
    }));
  }

  private async assertWorkspaceBudget(
    sandbox: E2BSandbox,
    additionalBytes = 0,
  ): Promise<void> {
    const quotedRoot = `'${this.workspaceRoot.replaceAll("'", "'\\''")}'`;
    let output = "";
    const result = await sandbox.commands.run(
      `du -sk -- ${quotedRoot} && find ${quotedRoot} -type f | wc -l`,
      {
        timeoutMs: 5_000,
        retainOutput: false,
        onStdout: (chunk) => {
          if (output.length < 512)
            output += chunk.slice(0, 512 - output.length);
        },
      },
    );
    const [sizeLine, fileCountLine] = output.trim().split(/\r?\n/);
    const usedKiB = Number.parseInt(sizeLine?.trim().split(/\s+/)[0] ?? "", 10);
    const fileCount = Number.parseInt(fileCountLine ?? "", 10);
    if (
      result.exitCode !== 0 ||
      !Number.isFinite(usedKiB) ||
      !Number.isFinite(fileCount)
    ) {
      throw new SandboxError(
        "provider_unavailable",
        "Could not verify sandbox workspace limits",
        true,
      );
    }
    if (
      usedKiB * 1024 + additionalBytes > MAX_WORKSPACE_BYTES ||
      fileCount > MAX_WORKSPACE_FILES
    ) {
      throw new SandboxError(
        "invalid_input",
        `Workspace limit reached (${MAX_WORKSPACE_FILES} files or ${MAX_WORKSPACE_BYTES / (1024 * 1024)} MiB)`,
      );
    }
  }

  private async withSandbox<T>(
    sessionId: string,
    operation: (sandbox: E2BSandbox) => Promise<T>,
  ): Promise<T> {
    return withNormalizedSandboxErrors(async () => {
      const sandbox = await BaseSandbox.connect(sessionId, {
        apiKey: this.apiKey,
      });
      return operation(sandbox);
    });
  }

  private async withDesktop<T>(
    sessionId: string,
    operation: (sandbox: E2BDesktopSandbox) => Promise<T>,
  ): Promise<T> {
    return withNormalizedSandboxErrors(async () => {
      const info = await BaseSandbox.getInfo(sessionId, {
        apiKey: this.apiKey,
      });
      if (info.metadata.desktop !== "true") {
        throw new SandboxError(
          "unsupported_operation",
          "Desktop operations are unavailable for this session",
        );
      }
      const sandbox = await DesktopSandbox.connect(sessionId, {
        apiKey: this.apiKey,
      });
      return operation(sandbox);
    });
  }

  private toSession(
    id: string,
    info: Awaited<ReturnType<typeof BaseSandbox.getInfo>>,
  ): SandboxSession {
    return {
      id,
      state: info.state === "paused" ? "paused" : "running",
      capabilities: { desktop: info.metadata.desktop === "true" },
      workspaceRoot: this.workspaceRoot,
      expiresAt:
        info.state === "paused" ? (info.pausedExpiresAt ?? null) : info.endAt,
    };
  }

  private hashChatId(chatId: string): string {
    return createHash("sha256").update(chatId).digest("hex");
  }

  private async validateCoordinates(
    sandbox: E2BDesktopSandbox,
    x: number,
    y: number,
  ): Promise<void> {
    const { width, height } = await sandbox.getScreenSize();
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height
    ) {
      throw new SandboxError(
        "invalid_input",
        `Coordinates must be inside the ${width}x${height} sandbox screen`,
      );
    }
  }
}
