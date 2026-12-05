import { randomUUID } from "node:crypto";
import type {
  ClickInput,
  CommandResult,
  CreateOrResumeSandboxInput,
  ListFilesInput,
  MoveMouseInput,
  PressKeyInput,
  ReadFileInput,
  ReadFileResult,
  RunCommandInput,
  SandboxFileEntry,
  SandboxProvider,
  SandboxSession,
  ScreenCapture,
  ScrollInput,
  TypeTextInput,
  WriteFileInput,
} from "./core";
import {
  resolveWorkspacePath,
  SandboxError,
  toWorkspaceRelativePath,
} from "./core";

type FakeSessionRecord = {
  chatId: string;
  session: SandboxSession;
  files: Map<string, Uint8Array>;
};

export type FakeSandboxAction =
  | { type: "click"; input: ClickInput }
  | { type: "moveMouse"; input: MoveMouseInput }
  | { type: "scroll"; input: ScrollInput }
  | { type: "typeText"; input: TypeTextInput }
  | { type: "pressKey"; input: PressKeyInput }
  | { type: "captureScreen" };

export class FakeSandboxProvider implements SandboxProvider {
  readonly actions: FakeSandboxAction[] = [];
  private readonly sessions = new Map<string, FakeSessionRecord>();
  private readonly sessionsByChat = new Map<string, string>();

  async createOrResumeSession(
    input: CreateOrResumeSandboxInput,
  ): Promise<SandboxSession> {
    let record = input.sessionId ? this.getRecord(input.sessionId) : undefined;
    if (record && record.chatId !== input.chatId) {
      throw new SandboxError("not_found", "Sandbox session was not found");
    }
    if (!record) {
      const existingId = this.sessionsByChat.get(input.chatId);
      record = existingId ? this.sessions.get(existingId) : undefined;
    }

    if (record) {
      if (input.desktop && !record.session.capabilities.desktop) {
        throw new SandboxError(
          "unsupported_operation",
          "This session was created without desktop support",
        );
      }
      record.session = { ...record.session, state: "running" };
      return this.cloneSession(record.session);
    }

    const id = `fake-${randomUUID()}`;
    const session: SandboxSession = {
      id,
      state: "running",
      capabilities: { desktop: input.desktop ?? false },
      workspaceRoot: "/workspace",
      expiresAt: input.timeoutMs
        ? new Date(Date.now() + input.timeoutMs)
        : null,
    };
    this.sessions.set(id, { chatId: input.chatId, session, files: new Map() });
    this.sessionsByChat.set(input.chatId, id);
    return this.cloneSession(session);
  }

  async pauseSession(sessionId: string): Promise<SandboxSession> {
    const record = this.getRecord(sessionId);
    record.session = { ...record.session, state: "paused" };
    return this.cloneSession(record.session);
  }

  async destroySession(sessionId: string): Promise<void> {
    const record = this.getRecord(sessionId);
    if (record.session.state === "destroyed") return;
    record.session = { ...record.session, state: "destroyed" };
    record.files.clear();
    this.sessionsByChat.delete(record.chatId);
  }

  async runCommand(
    sessionId: string,
    input: RunCommandInput,
  ): Promise<CommandResult> {
    this.getRunningRecord(sessionId);
    const output = `fake: ${input.command}`;
    const maxOutputBytes = input.maxOutputBytes ?? 16_384;
    const outputBytes = new TextEncoder().encode(output);
    const truncated = outputBytes.byteLength > maxOutputBytes;
    const stdout = new TextDecoder().decode(
      outputBytes.slice(0, Math.max(0, maxOutputBytes)),
    );
    return { exitCode: 0, stdout, stderr: "", truncated };
  }

  async readFile(
    sessionId: string,
    input: ReadFileInput,
  ): Promise<ReadFileResult> {
    const record = this.getRunningRecord(sessionId);
    const filePath = resolveWorkspacePath(
      record.session.workspaceRoot,
      input.path,
    );
    const content = record.files.get(filePath);
    if (!content) {
      throw new SandboxError("not_found", `File not found: ${input.path}`);
    }

    if (input.encoding === "bytes") {
      return { encoding: "bytes", content: content.slice() };
    }
    return { encoding: "utf8", content: new TextDecoder().decode(content) };
  }

  async writeFile(sessionId: string, input: WriteFileInput): Promise<void> {
    const record = this.getRunningRecord(sessionId);
    const filePath = resolveWorkspacePath(
      record.session.workspaceRoot,
      input.path,
    );
    const content =
      typeof input.content === "string"
        ? new TextEncoder().encode(input.content)
        : input.content.slice();
    record.files.set(filePath, content);
  }

  async listFiles(
    sessionId: string,
    input: ListFilesInput = {},
  ): Promise<SandboxFileEntry[]> {
    const record = this.getRunningRecord(sessionId);
    const directory = resolveWorkspacePath(
      record.session.workspaceRoot,
      input.path,
    );
    const entries = new Map<string, SandboxFileEntry>();

    for (const [filePath, content] of record.files) {
      if (!filePath.startsWith(`${directory}/`)) continue;
      const relativeToDirectory = filePath.slice(directory.length + 1);
      const segments = relativeToDirectory.split("/");
      if (!input.recursive && segments.length > 1) {
        const childPath = `${directory}/${segments[0]}`;
        entries.set(childPath, {
          path: toWorkspaceRelativePath(
            record.session.workspaceRoot,
            childPath,
          ),
          name: segments[0],
          kind: "directory",
          size: 0,
        });
        continue;
      }

      entries.set(filePath, {
        path: toWorkspaceRelativePath(record.session.workspaceRoot, filePath),
        name: segments.at(-1) ?? "",
        kind: "file",
        size: content.byteLength,
      });
    }

    return [...entries.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  async click(sessionId: string, input: ClickInput): Promise<void> {
    this.requireDesktop(sessionId);
    this.validateCoordinates(input.x, input.y);
    if (input.clickCount === 2 && input.button && input.button !== "left") {
      throw new SandboxError(
        "invalid_input",
        "Double-click is supported only with the left mouse button",
      );
    }
    this.actions.push({ type: "click", input: { ...input } });
  }

  async moveMouse(sessionId: string, input: MoveMouseInput): Promise<void> {
    this.requireDesktop(sessionId);
    this.validateCoordinates(input.x, input.y);
    this.actions.push({ type: "moveMouse", input: { ...input } });
  }

  async scroll(sessionId: string, input: ScrollInput): Promise<void> {
    this.requireDesktop(sessionId);
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new SandboxError("invalid_input", "Scroll amount must be positive");
    }
    this.actions.push({ type: "scroll", input: { ...input } });
  }

  async typeText(sessionId: string, input: TypeTextInput): Promise<void> {
    this.requireDesktop(sessionId);
    this.actions.push({ type: "typeText", input: { ...input } });
  }

  async pressKey(sessionId: string, input: PressKeyInput): Promise<void> {
    this.requireDesktop(sessionId);
    if (
      input.keys.length === 0 ||
      input.keys.some((key) => key.trim() === "")
    ) {
      throw new SandboxError(
        "invalid_input",
        "At least one non-empty key is required",
      );
    }
    this.actions.push({
      type: "pressKey",
      input: { ...input, keys: [...input.keys] },
    });
  }

  async captureScreen(sessionId: string): Promise<ScreenCapture> {
    this.requireDesktop(sessionId);
    this.actions.push({ type: "captureScreen" });
    return {
      contentType: "image/png",
      bytes: Uint8Array.from(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p3sAAAAASUVORK5CYII=",
          "base64",
        ),
      ),
    };
  }

  private cloneSession(session: SandboxSession): SandboxSession {
    return { ...session, capabilities: { ...session.capabilities } };
  }

  private getRecord(sessionId: string): FakeSessionRecord {
    const record = this.sessions.get(sessionId);
    if (!record || record.session.state === "destroyed") {
      throw new SandboxError("not_found", "Sandbox session was not found");
    }
    return record;
  }

  private getRunningRecord(sessionId: string): FakeSessionRecord {
    const record = this.getRecord(sessionId);
    if (record.session.state !== "running") {
      throw new SandboxError(
        "not_running",
        "Sandbox session is not running",
        true,
      );
    }
    return record;
  }

  private requireDesktop(sessionId: string): FakeSessionRecord {
    const record = this.getRunningRecord(sessionId);
    if (!record.session.capabilities.desktop) {
      throw new SandboxError(
        "unsupported_operation",
        "Desktop operations are unavailable for this session",
      );
    }
    return record;
  }

  private validateCoordinates(x: number, y: number): void {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < 0 ||
      y < 0 ||
      x >= 1024 ||
      y >= 768
    ) {
      throw new SandboxError(
        "invalid_input",
        "Coordinates must be inside the 1024x768 sandbox screen",
      );
    }
  }
}
