import { ArrowLeft, Compass } from "lucide-react";
import Link from "next/link";

export default function DashboardNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-5 flex size-12 items-center justify-center rounded-2xl border border-border/60 bg-muted/60 text-muted-foreground">
        <Compass className="size-5" />
      </div>
      <p className="mb-1.5 font-mono text-xs tracking-wider text-muted-foreground uppercase">
        404
      </p>
      <h1 className="text-xl font-medium tracking-tight text-foreground">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        The dashboard page you&apos;re looking for doesn&apos;t exist or
        isn&apos;t accessible.
      </p>
      <Link
        href="/dashboard"
        className="mt-6 inline-flex h-9 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 active:scale-[0.97]"
      >
        <ArrowLeft className="size-4" />
        Back to Dashboard
      </Link>
    </div>
  );
}
