import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  COMPOSIO_OAUTH_STATE_COOKIE,
  getTrustedAppOrigin,
  syncWorkspaceConnections,
  verifyOAuthState,
} from "@/modules/connections/server";

const FAILURE_STATUS_REGEX = /^(failed|error|denied|cancelled|canceled)$/i;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildCallbackResponse(params: {
  status: number;
  title: string;
  heading: string;
  message: string;
  eventPayload:
    | { type: "echos:connection-updated" }
    | { type: "echos:connection-error"; message: string };
  autoClose: boolean;
  trustedOrigin: string | null;
}) {
  const safeTitle = escapeHtml(params.title);
  const safeHeading = escapeHtml(params.heading);
  const safeMessage = escapeHtml(params.message);
  const serializedPayload = JSON.stringify(params.eventPayload).replaceAll(
    "<",
    "\\u003c",
  );
  const targetOriginExpr = params.trustedOrigin
    ? JSON.stringify(params.trustedOrigin)
    : "window.location.origin";

  const closeOrRedirectScript = params.autoClose
    ? `if (window.opener) {
        window.close();
      } else {
        window.location.replace("/dashboard?connections=updated");
      }`
    : "";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${safeTitle}</title>
  </head>
  <body style="font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; height: 100vh; margin: 0; text-align: center; padding: 24px;">
    <h1 style="font-size: 1.125rem; margin: 0;">${safeHeading}</h1>
    <p style="font-size: 0.9375rem; color: #555; margin: 0;">${safeMessage}</p>
    <script>
      (function () {
        var payload = ${serializedPayload};
        var targetOrigin = ${targetOriginExpr};
        if (typeof BroadcastChannel !== "undefined") {
          var channel = new BroadcastChannel("echos:connections");
          channel.postMessage(payload);
          channel.close();
        }
        if (window.opener) {
          window.opener.postMessage(payload, targetOrigin);
        }
        ${closeOrRedirectScript}
      })();
    </script>
  </body>
</html>`;

  const response = new NextResponse(html, {
    status: params.status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });

  response.cookies.delete({
    name: COMPOSIO_OAUTH_STATE_COOKIE,
    path: "/api/connections/callback",
  });

  return response;
}

export async function GET(request: Request) {
  const { userId } = await auth();
  const trustedOrigin = getTrustedAppOrigin();

  if (!userId) {
    return buildCallbackResponse({
      status: 401,
      title: "Authentication required",
      heading: "Sign in required",
      message:
        "Your session expired. Sign in to Echos and try connecting again.",
      eventPayload: {
        type: "echos:connection-error",
        message: "Your session expired. Please sign in and try again.",
      },
      autoClose: false,
      trustedOrigin,
    });
  }

  const url = new URL(request.url);
  const queryState = url.searchParams.get("state");
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(COMPOSIO_OAUTH_STATE_COOKIE)?.value;

  if (!verifyOAuthState(stateCookie, userId, queryState)) {
    return buildCallbackResponse({
      status: 400,
      title: "Invalid connection state",
      heading: "Connection verification failed",
      message:
        "Invalid or expired OAuth state. Please start the connection again.",
      eventPayload: {
        type: "echos:connection-error",
        message: "Invalid or expired OAuth state. Please try connecting again.",
      },
      autoClose: false,
      trustedOrigin,
    });
  }

  const errorParam = url.searchParams.get("error")?.trim() ?? "";
  const errorDesc = url.searchParams.get("error_description")?.trim() ?? "";
  const statusParam = url.searchParams.get("status")?.trim() ?? "";

  if (errorParam || FAILURE_STATUS_REGEX.test(statusParam)) {
    const errorMessage =
      errorDesc ||
      errorParam ||
      "The app connection was cancelled or declined.";
    return buildCallbackResponse({
      status: 400,
      title: "Connection failed",
      heading: "Connection was not completed",
      message: errorMessage,
      eventPayload: {
        type: "echos:connection-error",
        message: errorMessage,
      },
      autoClose: false,
      trustedOrigin,
    });
  }

  try {
    await syncWorkspaceConnections(userId);
  } catch (error) {
    console.error("Failed to sync connections in OAuth callback:", error);
    return buildCallbackResponse({
      status: 500,
      title: "Connection sync failed",
      heading: "Could not finalize connection",
      message:
        "We could not sync your connected app. Close this window and click Refresh in Connections.",
      eventPayload: {
        type: "echos:connection-error",
        message:
          "Failed to sync connected account. Please refresh connections.",
      },
      autoClose: false,
      trustedOrigin,
    });
  }

  return buildCallbackResponse({
    status: 200,
    title: "Connection updated",
    heading: "Connection complete",
    message: "You can close this window.",
    eventPayload: { type: "echos:connection-updated" },
    autoClose: true,
    trustedOrigin,
  });
}
