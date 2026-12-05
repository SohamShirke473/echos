import "server-only";

import { createHash } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { MAX_ARTIFACT_BYTES, storeArtifact } from "@/lib/s3/artifacts";
import type {
  ClickInput,
  MoveMouseInput,
  PressKeyInput,
  SandboxOperation,
  SandboxProvider,
  ScrollInput,
  TypeTextInput,
} from "./core";
import { SandboxError } from "./core";

const MAX_FILE_READ_BYTES = 32 * 1024;
const MAX_LIST_ENTRIES = 200;

export type SandboxExecutionContext = {
  provider: SandboxProvider;
  sessionId: string;
  chatId: string;
  userId: string;
  assistantMessageId: string;
};

function getFileType(filename: string, bytes: Uint8Array) {
  const extension = path.posix.extname(filename).toLowerCase();
  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte);

  if (
    extension === ".pdf" &&
    new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"
  ) {
    return { contentType: "application/pdf", kind: "document" as const };
  }
  if (extension === ".pptx" && startsWith(0x50, 0x4b, 0x03, 0x04)) {
    return {
      contentType:
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      kind: "document" as const,
    };
  }
  if (extension === ".md" || extension === ".markdown") {
    return { contentType: "text/markdown", kind: "document" as const };
  }
  if (extension === ".txt" || extension === ".log" || extension === ".csv") {
    return { contentType: "text/plain", kind: "document" as const };
  }
  if (
    extension === ".png" &&
    startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  ) {
    return { contentType: "image/png", kind: "screenshot" as const };
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    if (startsWith(0xff, 0xd8, 0xff)) {
      return { contentType: "image/jpeg", kind: "screenshot" as const };
    }
  }
  if (extension === ".gif") {
    const signature = new TextDecoder().decode(bytes.slice(0, 6));
    if (signature === "GIF87a" || signature === "GIF89a") {
      return { contentType: "image/gif", kind: "screenshot" as const };
    }
  }
  if (
    extension === ".webp" &&
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
  ) {
    return { contentType: "image/webp", kind: "screenshot" as const };
  }

  return { contentType: "application/octet-stream", kind: "other" as const };
}

function artifactResult(
  artifact: {
    id: string;
    filename: string;
    contentType: string;
    size: number;
    checksum: string;
  },
  preview?: {
    id: string;
    filename: string;
    contentType: string;
    size: number;
  },
) {
  return {
    success: true,
    artifactId: artifact.id,
    filename: artifact.filename,
    contentType: artifact.contentType,
    size: artifact.size,
    checksum: artifact.checksum,
    url: `/api/artifacts/${encodeURIComponent(artifact.id)}`,
    ...(preview
      ? {
          preview: {
            artifactId: preview.id,
            filename: preview.filename,
            contentType: preview.contentType,
            size: preview.size,
          },
        }
      : {}),
  };
}

function shellQuote(value: string) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function isPptx(contentType: string) {
  return (
    contentType ===
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  );
}

async function createPptxPreview({
  provider,
  sessionId,
  chatId,
  userId,
  assistantMessageId,
  filePath,
  filename,
}: SandboxExecutionContext & {
  filePath: string;
  filename: string;
}): Promise<
  | {
      id: string;
      filename: string;
      contentType: string;
      size: number;
    }
  | undefined
> {
  const folder = `.echos-previews/${createHash("sha256").update(filePath).digest("hex").slice(0, 12)}`;
  const sourceBaseName = path.posix.basename(
    filePath,
    path.posix.extname(filePath),
  );
  const pdfPath = `${folder}/${sourceBaseName}.pdf`;
  const inputPath = shellQuote(filePath);
  const outputFolder = shellQuote(folder);
  let conversion: Awaited<ReturnType<SandboxProvider["runCommand"]>>;
  try {
    conversion = await provider.runCommand(sessionId, {
      command: `mkdir -p -- ${outputFolder} && (libreoffice --headless --convert-to pdf --outdir ${outputFolder} ${inputPath} >/dev/null 2>&1 || soffice --headless --convert-to pdf --outdir ${outputFolder} ${inputPath} >/dev/null 2>&1)`,
      timeoutMs: 20_000,
      maxOutputBytes: 2_048,
    });
  } catch {
    return undefined;
  }
  if (conversion.exitCode !== 0) {
    await provider
      .runCommand(sessionId, {
        command: `rm -f -- ${shellQuote(pdfPath)}`,
        timeoutMs: 5_000,
        maxOutputBytes: 0,
      })
      .catch(() => undefined);
    return undefined;
  }

  try {
    const result = await provider.readFile(sessionId, {
      path: pdfPath,
      encoding: "bytes",
    });
    if (
      result.encoding !== "bytes" ||
      result.content.byteLength < 5 ||
      new TextDecoder().decode(result.content.slice(0, 5)) !== "%PDF-"
    ) {
      return undefined;
    }
    if (result.content.byteLength > MAX_ARTIFACT_BYTES) return undefined;

    const preview = await storeArtifact({
      userId,
      chatId,
      messageId: assistantMessageId,
      filename: `${path.posix.basename(filename, path.posix.extname(filename))}.pdf`,
      contentType: "application/pdf",
      bytes: result.content,
      kind: "document",
    });
    return {
      id: preview.id,
      filename: preview.filename,
      contentType: preview.contentType,
      size: preview.size,
    };
  } catch {
    return undefined;
  } finally {
    await provider
      .runCommand(sessionId, {
        command: `rm -f -- ${shellQuote(pdfPath)}`,
        timeoutMs: 5_000,
        maxOutputBytes: 0,
      })
      .catch(() => undefined);
  }
}

export async function executeSandboxOperation(
  operation: Exclude<SandboxOperation, "prepare">,
  input: Record<string, unknown>,
  context: SandboxExecutionContext,
): Promise<Record<string, unknown>> {
  const { provider, sessionId, chatId, userId, assistantMessageId } = context;

  switch (operation) {
    case "run_command": {
      const result = await provider.runCommand(sessionId, {
        command: String(input.command),
        workingDirectory:
          typeof input.workingDirectory === "string"
            ? input.workingDirectory
            : undefined,
        timeoutMs: 20_000,
        maxOutputBytes: 16_384,
      });
      return { success: true, ...result };
    }
    case "read_file": {
      const result = await provider.readFile(sessionId, {
        path: String(input.path),
        encoding: "utf8",
      });
      if (result.encoding !== "utf8") {
        throw new SandboxError("unknown", "Expected UTF-8 file content");
      }
      const bytes = new TextEncoder().encode(result.content);
      const truncated = bytes.byteLength > MAX_FILE_READ_BYTES;
      const content = truncated
        ? new TextDecoder().decode(bytes.slice(0, MAX_FILE_READ_BYTES))
        : result.content;
      return { success: true, path: input.path, content, truncated };
    }
    case "write_file": {
      await provider.writeFile(sessionId, {
        path: String(input.path),
        content: String(input.content),
      });
      return { success: true, path: input.path };
    }
    case "list_files": {
      const entries = await provider.listFiles(sessionId, {
        path: typeof input.path === "string" ? input.path : undefined,
        recursive: input.recursive === true,
      });
      return {
        success: true,
        entries: entries.slice(0, MAX_LIST_ENTRIES),
        truncated: entries.length > MAX_LIST_ENTRIES,
      };
    }
    case "click":
      await provider.click(sessionId, input as unknown as ClickInput);
      return { success: true };
    case "move_mouse":
      await provider.moveMouse(sessionId, input as unknown as MoveMouseInput);
      return { success: true };
    case "scroll":
      await provider.scroll(sessionId, input as unknown as ScrollInput);
      return { success: true };
    case "type_text":
      await provider.typeText(sessionId, input as unknown as TypeTextInput);
      return { success: true };
    case "press_key":
      await provider.pressKey(sessionId, input as unknown as PressKeyInput);
      return { success: true };
    case "view_screen":
    case "capture_screenshot": {
      const capture = await provider.captureScreen(sessionId);
      if (capture.bytes.byteLength > MAX_ARTIFACT_BYTES) {
        throw new SandboxError(
          "invalid_input",
          "Screenshot exceeds the artifact size limit",
        );
      }
      const modelImage =
        operation === "view_screen"
          ? await sharp(capture.bytes)
              .resize({
                width: 800,
                height: 600,
                fit: "inside",
                withoutEnlargement: true,
              })
              .jpeg({ quality: 70, mozjpeg: true })
              .toBuffer()
          : capture.bytes;
      const contentType =
        operation === "view_screen" ? "image/jpeg" : capture.contentType;
      const extension = operation === "view_screen" ? "jpg" : "png";

      const artifact = await storeArtifact({
        userId,
        chatId,
        messageId: assistantMessageId,
        filename: `screen-${assistantMessageId}.${extension}`,
        contentType,
        bytes: modelImage,
        kind: operation === "view_screen" ? "internal_screen" : "screenshot",
      });
      return artifactResult(artifact);
    }
    case "publish_file": {
      const filePath = String(input.path);
      const result = await provider.readFile(sessionId, {
        path: filePath,
        encoding: "bytes",
      });
      if (result.encoding !== "bytes") {
        throw new SandboxError("unknown", "Expected binary file content");
      }
      if (result.content.byteLength > MAX_ARTIFACT_BYTES) {
        throw new SandboxError(
          "invalid_input",
          "File exceeds the artifact size limit",
        );
      }

      const filename =
        typeof input.filename === "string" && input.filename.trim()
          ? input.filename
          : path.posix.basename(filePath);
      const fileType = getFileType(filename, result.content);
      const artifact = await storeArtifact({
        userId,
        chatId,
        messageId: assistantMessageId,
        filename,
        contentType: fileType.contentType,
        bytes: result.content,
        kind: fileType.kind,
      });
      const preview =
        fileType.contentType && isPptx(fileType.contentType)
          ? await createPptxPreview({
              ...context,
              filePath,
              filename,
            })
          : undefined;
      return artifactResult(artifact, preview);
    }
  }
}
