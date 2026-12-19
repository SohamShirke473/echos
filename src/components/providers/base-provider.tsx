import type { ReactNode } from "react";
import { ClerkProvider } from "./clerk-provider";
import { QueryProvider } from "./query-provider";
import { ThemeProvider } from "./theme-provider";

export function BaseProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ClerkProvider>
        <QueryProvider>{children}</QueryProvider>
      </ClerkProvider>
    </ThemeProvider>
  );
}
