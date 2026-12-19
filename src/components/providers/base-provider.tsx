import type { ReactNode } from "react";
import { ClerkProvider } from "./clerk-provider";

export function BaseProvider({ children }: { children: ReactNode }) {
  return <ClerkProvider>{children}</ClerkProvider>;
}
