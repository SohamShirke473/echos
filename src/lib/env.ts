import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod";

export const env = createEnv({
  server: {
    CLERK_SECRET_KEY: z.string().min(1),
    AWS_ACCESS_KEY_ID: z.string().min(1),
    AWS_ENDPOINT_URL_S3: z.url().optional(),
    AWS_REGION: z.string().min(1),
    AWS_SECRET_ACCESS_KEY: z.string().min(1),
    COMPOSIO_API_KEY: z.string().min(1),
    DATABASE_URL: z.url(),
    E2B_API_KEY: z.string().min(1),
    NVIDIA_API_KEY: z.string().min(1),
    S3_BUCKET: z.string().min(1),
    SANDBOX_ENABLED: z.enum(["true", "false"]).default("false"),
    SANDBOX_PROVIDER: z.enum(["e2b"]).default("e2b"),
  },
  client: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  },
});
