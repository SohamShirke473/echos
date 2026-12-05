import { describe, expect, test } from "bun:test";
import {
  getSandboxLifecycleAction,
  SANDBOX_IDLE_PAUSE_MS,
  SANDBOX_IDLE_TIMEOUT_MS,
  SandboxError,
  sandboxOperationInputs,
  stableJsonStringify,
} from "./core.ts";
import { FakeSandboxProvider } from "./fake-provider.ts";

describe("Sandbox tool contract", () => {
  test("normalizes input defaults and rejects out-of-range desktop actions", () => {
    expect(sandboxOperationInputs.prepare.parse({})).toEqual({
      desktop: false,
    });
    expect(
      sandboxOperationInputs.click.safeParse({ x: 1024, y: 10 }).success,
    ).toBe(false);
    expect(
      sandboxOperationInputs.press_key.safeParse({ keys: ["CTRL", "ENTER"] })
        .success,
    ).toBe(true);
    expect(
      sandboxOperationInputs.press_key.safeParse({ keys: ["CTRL + DROP"] })
        .success,
    ).toBe(false);
  });

  test("canonicalizes JSON input independent of key order", () => {
    expect(stableJsonStringify({ b: 2, a: { y: 4, x: 3 } })).toBe(
      stableJsonStringify({ a: { x: 3, y: 4 }, b: 2 }),
    );
  });
});

describe("FakeSandboxProvider contract", () => {
  test("creates, resumes, pauses, and destroys a chat session", async () => {
    const provider = new FakeSandboxProvider();
    const created = await provider.createOrResumeSession({ chatId: "chat-1" });

    expect(created.state).toBe("running");
    expect(created.capabilities.desktop).toBe(false);
    await expect(
      provider.createOrResumeSession({
        chatId: "another-chat",
        sessionId: created.id,
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    const paused = await provider.pauseSession(created.id);
    expect(paused.state).toBe("paused");

    const resumed = await provider.createOrResumeSession({
      chatId: "chat-1",
      sessionId: created.id,
    });
    expect(resumed.id).toBe(created.id);
    expect(resumed.state).toBe("running");

    await provider.destroySession(created.id);
    await expect(provider.listFiles(created.id)).rejects.toMatchObject({
      code: "not_found",
    });
  });

  test("normalizes workspace operations and keeps file paths inside the root", async () => {
    const provider = new FakeSandboxProvider();
    const session = await provider.createOrResumeSession({
      chatId: "chat-files",
    });

    const command = await provider.runCommand(session.id, {
      command: "printf hello",
    });
    expect(command).toEqual({
      exitCode: 0,
      stdout: "fake: printf hello",
      stderr: "",
      truncated: false,
    });

    await provider.writeFile(session.id, {
      path: "reports/summary.md",
      content: "hello from the sandbox",
    });
    expect(
      await provider.readFile(session.id, { path: "reports/summary.md" }),
    ).toEqual({ encoding: "utf8", content: "hello from the sandbox" });
    expect(await provider.listFiles(session.id, { recursive: true })).toEqual([
      {
        path: "reports/summary.md",
        name: "summary.md",
        kind: "file",
        size: 22,
      },
    ]);

    await expect(
      provider.writeFile(session.id, {
        path: "../../outside.txt",
        content: "no",
      }),
    ).rejects.toBeInstanceOf(SandboxError);
  });

  test("provides desktop actions only when the session supports them", async () => {
    const provider = new FakeSandboxProvider();
    const workspaceSession = await provider.createOrResumeSession({
      chatId: "chat-workspace-only",
    });
    await expect(
      provider.captureScreen(workspaceSession.id),
    ).rejects.toMatchObject({ code: "unsupported_operation" });

    const desktopSession = await provider.createOrResumeSession({
      chatId: "chat-desktop",
      desktop: true,
    });
    await provider.click(desktopSession.id, { x: 25, y: 40 });
    await provider.moveMouse(desktopSession.id, { x: 30, y: 45 });
    await provider.scroll(desktopSession.id, { direction: "down", amount: 2 });
    await provider.typeText(desktopSession.id, { text: "hello" });
    await provider.pressKey(desktopSession.id, { keys: ["CTRL", "ENTER"] });
    const screen = await provider.captureScreen(desktopSession.id);

    expect(provider.actions.map((action) => action.type)).toEqual([
      "click",
      "moveMouse",
      "scroll",
      "typeText",
      "pressKey",
      "captureScreen",
    ]);
    expect(screen.contentType).toBe("image/png");
    expect(screen.bytes.byteLength).toBeGreaterThan(0);
  });

  test("validates desktop coordinates and key input", async () => {
    const provider = new FakeSandboxProvider();
    const session = await provider.createOrResumeSession({
      chatId: "chat-validation",
      desktop: true,
    });

    await expect(
      provider.click(session.id, { x: 1024, y: 10 }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      provider.pressKey(session.id, { keys: [] }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("sandbox lifecycle policy", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");

  test("sets a five-minute running timeout with a reaper safety margin", () => {
    expect(SANDBOX_IDLE_TIMEOUT_MS).toBe(5 * 60 * 1000);
    expect(SANDBOX_IDLE_PAUSE_MS).toBe(4 * 60 * 1000);
  });

  test("pauses running sessions after the idle grace period", () => {
    expect(
      getSandboxLifecycleAction(
        {
          state: "running",
          lastUsedAt: new Date(now.getTime() - SANDBOX_IDLE_PAUSE_MS),
          expiresAt: new Date(now.getTime() + 60_000),
        },
        now,
      ),
    ).toBe("pause");
  });

  test("keeps recently used and already paused sessions alive", () => {
    expect(
      getSandboxLifecycleAction(
        {
          state: "running",
          lastUsedAt: new Date(now.getTime() - SANDBOX_IDLE_PAUSE_MS + 1),
          expiresAt: new Date(now.getTime() + 60_000),
        },
        now,
      ),
    ).toBe("keep");
    expect(
      getSandboxLifecycleAction(
        {
          state: "paused",
          lastUsedAt: new Date(now.getTime() - SANDBOX_IDLE_PAUSE_MS * 4),
          expiresAt: new Date(now.getTime() + 60_000),
        },
        now,
      ),
    ).toBe("keep");
  });

  test("pauses running sessions whose provider timeout has elapsed", () => {
    expect(
      getSandboxLifecycleAction(
        {
          state: "running",
          lastUsedAt: now,
          expiresAt: new Date(now.getTime() - 1),
        },
        now,
      ),
    ).toBe("pause");
  });

  test("destroys paused sessions after their retention expires", () => {
    expect(
      getSandboxLifecycleAction(
        {
          state: "paused",
          lastUsedAt: new Date(now.getTime() - SANDBOX_IDLE_PAUSE_MS * 4),
          expiresAt: new Date(now.getTime() - 1),
        },
        now,
      ),
    ).toBe("destroy");
  });
});
