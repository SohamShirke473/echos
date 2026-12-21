import { ArrowLeft, MessageSquareOff } from "lucide-react";
import Link from "next/link";

export default function ChatNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-5 flex size-12 items-center justify-center rounded-2xl border border-border/60 bg-muted/60 text-muted-foreground">
        <MessageSquareOff className="size-5" />
      </div>
      <p className="mb-1.5 font-mono text-xs tracking-wider text-muted-foreground uppercase">
        Chat unavailable
      </p>
      <h1 className="text-xl font-medium tracking-tight text-foreground">
        This chat isn&apos;t available
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        It may have been deleted, or you don&apos;t have access to this
        conversation.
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
