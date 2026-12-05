import { auth } from "@clerk/nextjs/server";
import { getArtifactForOwner, readArtifactBytes } from "@/lib/s3/artifacts";

const INLINE_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
  "text/markdown",
  "text/plain",
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ artifactId: string }> },
) {
  const { userId } = await auth();
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const { artifactId } = await context.params;
  const artifact = await getArtifactForOwner(artifactId, userId);
  if (!artifact) return new Response("Artifact not found", { status: 404 });

  const bytes = await readArtifactBytes(artifact.objectKey);
  const forceDownload =
    new URL(request.url).searchParams.get("download") === "1";
  const inline =
    INLINE_CONTENT_TYPES.has(artifact.contentType) && !forceDownload;
  const disposition = inline ? "inline" : "attachment";
  const safeFilename = artifact.filename
    .replace(/[\r\n"\\]/g, "_")
    .replace(/[^\x20-\x7e]/g, "_");
  const encodedFilename = encodeURIComponent(artifact.filename).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  const body = new Uint8Array(bytes).buffer as ArrayBuffer;
  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `${disposition}; filename="${safeFilename}"; filename*=UTF-8''${encodedFilename}`,
      "Content-Length": String(bytes.byteLength),
      "Content-Security-Policy":
        "default-src 'none'; sandbox; base-uri 'none'; form-action 'none'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Type": artifact.contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
