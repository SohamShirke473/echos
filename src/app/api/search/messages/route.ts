import { auth } from "@clerk/nextjs/server";
import * as z from "zod";
import { searchMessagesForUser } from "@/modules/chat/server";

const querySchema = z.object({
  q: z.string().trim().min(2).max(300),
  channelId: z.uuid().optional(),
  sessionId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export async function GET(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsed = querySchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    channelId: url.searchParams.get("channelId") ?? undefined,
    sessionId: url.searchParams.get("sessionId") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json({ results: [] });
  }

  const results = await searchMessagesForUser({
    ownerId: userId,
    query: parsed.data.q,
    channelId: parsed.data.channelId,
    sessionId: parsed.data.sessionId,
    limit: parsed.data.limit ?? 8,
  });

  return Response.json({ results });
}
