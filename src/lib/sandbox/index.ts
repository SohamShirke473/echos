import "server-only";

import { env } from "@/lib/env";
import {
  SandboxError,
  type SandboxProvider,
  type SandboxProviderId,
} from "./core";
import { E2BSandboxProvider } from "./providers/e2b";

const providerFactories: Record<SandboxProviderId, () => SandboxProvider> = {
  e2b: () => new E2BSandboxProvider({ apiKey: env.E2B_API_KEY }),
};

export function getSandboxProvider(providerId: string): SandboxProvider {
  if (!Object.hasOwn(providerFactories, providerId)) {
    throw new SandboxError(
      "unsupported_operation",
      `Sandbox provider is not configured: ${providerId}`,
    );
  }

  return providerFactories[providerId as SandboxProviderId]();
}

export function isSandboxProviderAvailable(
  providerId: string,
): providerId is SandboxProviderId {
  return Object.hasOwn(providerFactories, providerId);
}
