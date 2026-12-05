import { isToolUIPart, type UIMessage } from "ai";

export type ChatArtifactFile = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
};

export type ChatArtifact = ChatArtifactFile & {
  preview?: ChatArtifactFile;
};

export type ArtifactPreviewKind =
  | "pdf"
  | "image"
  | "markdown"
  | "text"
  | "download";

export function getArtifactPreviewKind(
  artifact: ChatArtifact,
): ArtifactPreviewKind {
  const file = artifact.preview ?? artifact;
  if (file.contentType === "application/pdf") return "pdf";
  if (
    file.contentType === "image/png" ||
    file.contentType === "image/jpeg" ||
    file.contentType === "image/gif" ||
    file.contentType === "image/webp"
  ) {
    return "image";
  }
  if (file.contentType === "text/markdown") return "markdown";
  if (file.contentType === "text/plain") return "text";
  return "download";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseArtifactFile(value: unknown): ChatArtifactFile | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.artifactId !== "string" ||
    value.artifactId.length === 0 ||
    typeof value.filename !== "string" ||
    value.filename.length === 0 ||
    typeof value.contentType !== "string" ||
    !Number.isSafeInteger(value.size) ||
    (value.size as number) < 0
  ) {
    return null;
  }

  return {
    id: value.artifactId,
    filename: value.filename,
    contentType: value.contentType,
    size: value.size as number,
    url: `/api/artifacts/${encodeURIComponent(value.artifactId)}`,
  };
}

export function artifactFromToolPart(
  part: UIMessage["parts"][number],
): ChatArtifact | null {
  if (!isToolUIPart(part) || part.state !== "output-available") return null;

  const toolName =
    part.type === "dynamic-tool"
      ? part.toolName
      : part.type.slice("tool-".length);
  if (
    toolName !== "sandbox_publish_file" &&
    toolName !== "sandbox_capture_screenshot"
  ) {
    return null;
  }

  if (!isRecord(part.output) || part.output.success !== true) return null;
  const artifact = parseArtifactFile(part.output);
  if (!artifact) return null;

  const preview = parseArtifactFile(part.output.preview);

  return { ...artifact, preview: preview ?? undefined };
}

export function getChatArtifacts(messages: UIMessage[]): ChatArtifact[] {
  const seen = new Set<string>();
  const result: ChatArtifact[] = [];

  for (const message of messages) {
    for (const part of message.parts) {
      const artifact = artifactFromToolPart(part);
      if (!artifact || seen.has(artifact.id)) continue;
      seen.add(artifact.id);
      result.push(artifact);
    }
  }

  return result;
}
