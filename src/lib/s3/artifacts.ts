import "server-only";

import { createHash, randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  type Artifact,
  type ArtifactKind,
  artifacts,
  chats,
} from "@/db/schema";
import { s3Bucket, s3Client } from "./client";

export const MAX_ARTIFACT_BYTES = 25 * 1024 * 1024;

export type StoreArtifactInput = {
  userId: string;
  chatId: string;
  messageId: string;
  filename: string;
  contentType: string;
  bytes: Uint8Array;
  kind: ArtifactKind;
};

function sanitizeFilename(filename: string): string {
  const safe = Array.from(
    filename.normalize("NFKC").replace(/[\\/]/g, "_"),
    (character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? "_" : character;
    },
  )
    .join("")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 180);

  return safe || "artifact.bin";
}

export async function storeArtifact(
  input: StoreArtifactInput,
): Promise<Artifact> {
  if (input.bytes.byteLength > MAX_ARTIFACT_BYTES) {
    throw new Error(`Artifact exceeds the ${MAX_ARTIFACT_BYTES}-byte limit`);
  }

  const id = randomUUID();
  const filename = sanitizeFilename(input.filename);
  const objectKey = [input.userId, input.chatId, id, filename]
    .map(encodeURIComponent)
    .join("/");
  const checksum = createHash("sha256").update(input.bytes).digest("hex");

  await s3Client.send(
    new PutObjectCommand({
      Bucket: s3Bucket,
      Key: objectKey,
      Body: input.bytes,
      ContentLength: input.bytes.byteLength,
      ContentType: input.contentType,
      Metadata: { sha256: checksum },
    }),
  );

  try {
    const [artifact] = await db
      .insert(artifacts)
      .values({
        id,
        userId: input.userId,
        chatId: input.chatId,
        messageId: input.messageId,
        objectKey,
        filename,
        contentType: input.contentType,
        size: input.bytes.byteLength,
        checksum,
        kind: input.kind,
      })
      .returning();

    if (!artifact) throw new Error("Artifact metadata was not saved");
    return artifact;
  } catch (error) {
    await s3Client
      .send(new DeleteObjectCommand({ Bucket: s3Bucket, Key: objectKey }))
      .catch(() => undefined);
    throw error;
  }
}

export async function getArtifactForOwner(
  artifactId: string,
  userId: string,
): Promise<Artifact | null> {
  const [row] = await db
    .select({ artifact: artifacts })
    .from(artifacts)
    .innerJoin(chats, eq(chats.id, artifacts.chatId))
    .where(
      and(
        eq(artifacts.id, artifactId),
        eq(artifacts.userId, userId),
        eq(chats.userId, userId),
        ne(artifacts.kind, "internal_screen"),
      ),
    )
    .limit(1);

  return row?.artifact ?? null;
}

export async function readInternalScreenForOwner({
  artifactId,
  chatId,
  userId,
}: {
  artifactId: string;
  chatId: string;
  userId: string;
}): Promise<{ objectKey: string; contentType: string } | null> {
  const [artifact] = await db
    .select({
      objectKey: artifacts.objectKey,
      contentType: artifacts.contentType,
    })
    .from(artifacts)
    .innerJoin(chats, eq(chats.id, artifacts.chatId))
    .where(
      and(
        eq(artifacts.id, artifactId),
        eq(artifacts.chatId, chatId),
        eq(artifacts.userId, userId),
        eq(chats.userId, userId),
        eq(artifacts.kind, "internal_screen"),
      ),
    )
    .limit(1);

  return artifact ?? null;
}

export async function readArtifactBytes(
  objectKey: string,
): Promise<Uint8Array> {
  const object = await s3Client.send(
    new GetObjectCommand({ Bucket: s3Bucket, Key: objectKey }),
  );

  if (!object.Body) throw new Error("Artifact object has no body");
  return object.Body.transformToByteArray();
}

export async function deleteArtifactObject(objectKey: string): Promise<void> {
  await s3Client.send(
    new DeleteObjectCommand({ Bucket: s3Bucket, Key: objectKey }),
  );
}
