import { tool } from "ai";
import {
  readArtifactBytes,
  readInternalScreenForOwner,
} from "@/lib/s3/artifacts";
import { type SandboxOperation, sandboxToolSchemas } from "./core";

type SandboxToolRequest = {
  operation: SandboxOperation;
  input: Record<string, unknown>;
  toolCallId: string;
};

type SandboxToolDispatch = (
  request: SandboxToolRequest,
) => Promise<Record<string, unknown>>;

function request(
  dispatch: SandboxToolDispatch,
  operation: SandboxOperation,
  input: Record<string, unknown>,
  toolCallId: string,
) {
  return dispatch({ operation, input, toolCallId });
}

export function createSandboxTools({
  chatId,
  userId,
  dispatch,
}: {
  chatId: string;
  userId: string;
  dispatch: SandboxToolDispatch;
}) {
  return {
    sandbox_prepare: tool({
      description:
        "Create or resume this chat's isolated workspace. Call this before any other sandbox tool. Set desktop=true only when the task requires GUI interaction; once prepared, desktop capability cannot be added to that session.",
      inputSchema: sandboxToolSchemas.prepare,
      execute: (input, { toolCallId }) =>
        request(dispatch, "prepare", input, toolCallId),
    }),
    sandbox_run_command: tool({
      description:
        "Run a bounded shell command inside the prepared chat workspace. Internet access is disabled. Use only for work inside this isolated workspace.",
      inputSchema: sandboxToolSchemas.runCommand,
      execute: (input, { toolCallId }) =>
        request(dispatch, "run_command", input, toolCallId),
    }),
    sandbox_read_file: tool({
      description: "Read a UTF-8 text file from the prepared chat workspace.",
      inputSchema: sandboxToolSchemas.readFile,
      execute: (input, { toolCallId }) =>
        request(dispatch, "read_file", input, toolCallId),
    }),
    sandbox_write_file: tool({
      description:
        "Write UTF-8 text to a file inside the prepared chat workspace. This tool accepts text files only; use shell commands for generated binary formats.",
      inputSchema: sandboxToolSchemas.writeFile,
      execute: (input, { toolCallId }) =>
        request(dispatch, "write_file", input, toolCallId),
    }),
    sandbox_list_files: tool({
      description:
        "List files and directories inside the prepared chat workspace.",
      inputSchema: sandboxToolSchemas.listFiles,
      execute: (input, { toolCallId }) =>
        request(dispatch, "list_files", input, toolCallId),
    }),
    sandbox_click: tool({
      description: "Click inside the prepared sandbox desktop.",
      inputSchema: sandboxToolSchemas.click,
      execute: (input, { toolCallId }) =>
        request(dispatch, "click", input, toolCallId),
    }),
    sandbox_move_mouse: tool({
      description: "Move the pointer inside the prepared sandbox desktop.",
      inputSchema: sandboxToolSchemas.moveMouse,
      execute: (input, { toolCallId }) =>
        request(dispatch, "move_mouse", input, toolCallId),
    }),
    sandbox_scroll: tool({
      description: "Scroll inside the prepared sandbox desktop.",
      inputSchema: sandboxToolSchemas.scroll,
      execute: (input, { toolCallId }) =>
        request(dispatch, "scroll", input, toolCallId),
    }),
    sandbox_type_text: tool({
      description: "Type text into the focused control in the sandbox desktop.",
      inputSchema: sandboxToolSchemas.typeText,
      execute: (input, { toolCallId }) =>
        request(dispatch, "type_text", input, toolCallId),
    }),
    sandbox_press_key: tool({
      description:
        "Press one or more keyboard keys in the prepared sandbox desktop. Use key names such as ENTER, TAB, CTRL, and A.",
      inputSchema: sandboxToolSchemas.pressKey,
      execute: (input, { toolCallId }) =>
        request(dispatch, "press_key", input, toolCallId),
    }),
    sandbox_view_screen: tool({
      description:
        "Capture the sandbox screen for your own visual reasoning. This is not published as a user-facing artifact.",
      inputSchema: sandboxToolSchemas.viewScreen,
      execute: (_input, { toolCallId }) =>
        request(dispatch, "view_screen", {}, toolCallId),
      toModelOutput: async ({ output }) => {
        if (output.success !== true || typeof output.artifactId !== "string") {
          return {
            type: "text",
            value: JSON.stringify(output),
          };
        }

        const artifact = await readInternalScreenForOwner({
          artifactId: output.artifactId,
          chatId,
          userId,
        });
        if (!artifact) {
          return { type: "text", value: "Screen capture is unavailable." };
        }

        const bytes = await readArtifactBytes(artifact.objectKey);
        return {
          type: "content",
          value: [
            {
              type: "file",
              filename:
                typeof output.filename === "string"
                  ? output.filename
                  : "sandbox-screen.jpg",
              mediaType: artifact.contentType,
              data: {
                type: "data",
                data: Buffer.from(bytes).toString("base64"),
              },
            },
          ],
        };
      },
    }),
    sandbox_capture_screenshot: tool({
      description:
        "Capture the sandbox screen and save it as a user-visible screenshot artifact.",
      inputSchema: sandboxToolSchemas.captureScreenshot,
      execute: (_input, { toolCallId }) =>
        request(dispatch, "capture_screenshot", {}, toolCallId),
    }),
    sandbox_publish_file: tool({
      description:
        "Publish one selected file from the workspace as a downloadable artifact. Use this only for final files intended for the user, not temporary files.",
      inputSchema: sandboxToolSchemas.publishFile,
      execute: (input, { toolCallId }) =>
        request(dispatch, "publish_file", input, toolCallId),
    }),
  };
}
