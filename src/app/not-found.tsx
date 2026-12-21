import { ArrowLeft, Home } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-svh flex-1 flex-col items-center justify-center bg-background px-6 py-16 text-center text-foreground">
      <p className="mb-2 font-mono text-xs tracking-wider text-muted-foreground uppercase">
        404
      </p>
      <h1 className="font-serif text-4xl font-normal tracking-tight sm:text-5xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.97]"
        >
          <ArrowLeft className="size-4" />
          Go to Dashboard
        </Link>
        <Link
          href="/"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted active:scale-[0.97]"
        >
          <Home className="size-4" />
          Back to Home
        </Link>
      </div>
    </main>
  );
}
