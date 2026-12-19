import { ClerkProvider as NextClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import type { ReactNode } from "react";

export function ClerkProvider({ children }: { children: ReactNode }) {
  return (
    <NextClerkProvider
      appearance={{ theme: shadcn }}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
    >
      {children}
    </NextClerkProvider>
  );
}
