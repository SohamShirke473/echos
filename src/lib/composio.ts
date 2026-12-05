import "server-only";

import { Composio } from "@composio/core";
import { VercelProvider } from "@composio/vercel";
import { env } from "@/lib/env";

export const composio = new Composio({
  apiKey: env.COMPOSIO_API_KEY,
  provider: new VercelProvider(),
  // The SDK records initialization telemetry with Date.now(), which breaks
  // Next.js prerendering under cacheComponents. Echos doesn't collect it.
  allowTracking: false,
  disableVersionCheck: true,
});
