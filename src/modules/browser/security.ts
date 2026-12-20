import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/env";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "metadata.google.internal",
  "metadata.goog",
]);

function isPrivateIpv4(hostname: string): boolean {
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;

  const octets = match.slice(1).map(Number);
  if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }

  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;

  return false;
}

function isPrivateIpv6(hostname: string): boolean {
  const bare = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!bare.includes(":")) return false;
  if (bare === "::1" || bare === "::") return true;
  if (bare.startsWith("fc") || bare.startsWith("fd")) return true;
  if (
    bare.startsWith("fe8") ||
    bare.startsWith("fe9") ||
    bare.startsWith("fea") ||
    bare.startsWith("feb")
  ) {
    return true;
  }

  // Block IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or normalized ::ffff:7f00:1)
  if (bare.startsWith("::ffff:")) {
    const mapped = bare.slice("::ffff:".length);
    if (isPrivateIpv4(mapped)) return true;
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = Number.parseInt(hexMatch[1], 16);
      const lo = Number.parseInt(hexMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      if (isPrivateIpv4(ipv4)) return true;
    }
  }

  // Block NAT64 well-known prefix and discard-only prefix
  if (bare.startsWith("64:ff9b:") || bare.startsWith("100::")) {
    return true;
  }

  return false;
}

/**
 * Validates that a URL is a safe public http(s) URL before navigating
 * a remote headless browser to it.
 */
export function assertSafeBrowserUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Unsupported URL protocol "${parsed.protocol}". Only http and https are allowed.`,
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isPrivateIpv4(hostname) ||
    isPrivateIpv6(hostname)
  ) {
    throw new Error(
      `Navigation to private or internal host "${hostname}" is not allowed.`,
    );
  }

  return parsed;
}

type BrowserResourceKind = "run" | "recording";

function getTokenSigningSecret(): string {
  const secret = env.CLOUDFLARE_API_TOKEN;
  if (!secret) {
    throw new Error("Cloudflare Browser Run is not configured.");
  }
  return secret;
}

/**
 * Creates an HMAC token binding a browser workflow runId or Cloudflare
 * recording sessionId to a specific Clerk userId.
 */
export function signBrowserResourceToken(
  kind: BrowserResourceKind,
  userId: string,
  resourceId: string,
): string {
  return createHmac("sha256", getTokenSigningSecret())
    .update(`browser:${kind}:${userId}:${resourceId}`)
    .digest("base64url");
}

/**
 * Constant-time verification that the caller's userId owns the given browser
 * resource token.
 */
export function verifyBrowserResourceToken(
  kind: BrowserResourceKind,
  userId: string,
  resourceId: string,
  token: string | null | undefined,
): boolean {
  if (!token || !env.CLOUDFLARE_API_TOKEN) {
    return false;
  }
  const expected = signBrowserResourceToken(kind, userId, resourceId);
  const actualBuf = Buffer.from(token);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}
