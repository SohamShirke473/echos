import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { syncWorkspaceConnections } from "@/modules/connections/composio";

export async function GET(request: Request) {
  const { userId } = await auth();
  const origin = new URL(request.url).origin;

  if (userId) {
    try {
      await syncWorkspaceConnections(userId);
    } catch (error) {
      console.error("Failed to sync connections in OAuth callback:", error);
    }
  }

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Connection updated</title>
  </head>
  <body style="font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0;">
    <p>Connection complete. You can close this window.</p>
    <script>
      if (window.opener) {
        window.opener.postMessage({ type: "echos:connection-updated" }, ${JSON.stringify(origin)});
        window.close();
      } else {
        window.location.replace("/dashboard?connections=updated");
      }
    </script>
  </body>
</html>`;

  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
