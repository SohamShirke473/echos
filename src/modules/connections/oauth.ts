import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { env } from "@/env";

export const COMPOSIO_OAUTH_STATE_COOKIE = "echos_composio_oauth_state";

const LOOPBACK_HOST_REGEX = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

export function getTrustedAppOrigin(): string | null {
  return env.APP_URL ? new URL(env.APP_URL).origin : null;
}

export async function resolveCallbackOrigin(): Promise<string> {
  const configuredOrigin = getTrustedAppOrigin();
  if (configuredOrigin) {
    return configuredOrigin;
  }

  if (process.env.NODE_ENV !== "production") {
    const hdrs = await headers();
    const host = hdrs.get("host");
    if (host && LOOPBACK_HOST_REGEX.test(host)) {
      return `http://${host}`;
    }
    return "http://localhost:3000";
  }

  throw new Error(
    "APP_URL must be configured in production for OAuth callbacks",
  );
}

export function createOAuthState(userId: string): {
  state: string;
  cookieValue: string;
} {
  const state = randomBytes(32).toString("base64url");
  return {
    state,
    cookieValue: `${userId}:${state}`,
  };
}

export function verifyOAuthState(
  cookieValue: string | undefined,
  userId: string,
  queryState: string | null,
): boolean {
  if (!cookieValue || !queryState) {
    return false;
  }

  const expected = Buffer.from(`${userId}:${queryState}`, "utf8");
  const actual = Buffer.from(cookieValue, "utf8");
  if (expected.length !== actual.length) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}
