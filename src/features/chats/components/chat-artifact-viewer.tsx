"use client";

import { DownloadIcon, FileTextIcon, ImageIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Streamdown } from "streamdown";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  type ChatArtifact,
  type ChatArtifactFile,
  getArtifactPreviewKind,
} from "@/features/chats/components/chat-artifacts";

function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function TextPreview({ artifact }: { artifact: ChatArtifactFile }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const requestUrl =
    reload === 0 ? artifact.url : `${artifact.url}?retry=${reload}`;

  useEffect(() => {
    const controller = new AbortController();
    setText(null);
    setError(null);

    fetch(requestUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("The file could not be loaded.");
        return response.text();
      })
      .then(setText)
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "The file could not be loaded.",
        );
      });

    return () => controller.abort();
  }, [requestUrl]);

  if (error) {
    return (
      <div className="flex flex-col items-start gap-3 p-6" role="alert">
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button
          onClick={() => setReload((value) => value + 1)}
          size="sm"
          variant="outline"
        >
          Try again
        </Button>
      </div>
    );
  }
  if (text === null) {
    return (
      <p aria-live="polite" className="p-6 text-sm text-muted-foreground">
        Loading preview…
      </p>
    );
  }

  if (artifact.contentType === "text/markdown") {
    return (
      <article className="prose prose-neutral dark:prose-invert max-w-none px-6 py-5 text-sm leading-relaxed">
        <Streamdown>{text}</Streamdown>
      </article>
    );
  }

  return (
    <pre className="max-w-full overflow-auto whitespace-pre-wrap wrap-break-word p-6 text-sm leading-relaxed">
      {text}
    </pre>
  );
}

function ArtifactPreview({ artifact }: { artifact: ChatArtifact }) {
  const file = artifact.preview ?? artifact;
  const previewKind = getArtifactPreviewKind(artifact);
  if (previewKind === "pdf") {
    return (
      <iframe
        className="h-full min-h-0 w-full bg-muted"
        src={file.url}
        title={`Preview of ${artifact.filename}`}
      />
    );
  }

  if (previewKind === "image") {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted/40 p-4">
        {/* The source is an authenticated same-origin artifact route, not a remote URL. */}
        {/* biome-ignore lint: dynamic artifact bytes are served through the authenticated route */}
        <img
          alt={artifact.filename}
          className="max-h-full max-w-full object-contain"
          src={file.url}
        />
      </div>
    );
  }

  if (previewKind === "markdown" || previewKind === "text") {
    return <TextPreview artifact={file} />;
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <FileTextIcon
        aria-hidden="true"
        className="size-8 text-muted-foreground"
      />
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
        This format is available as a download. The original file is unchanged.
      </p>
    </div>
  );
}

function ArtifactPanel({
  artifact,
  artifacts,
  onSelectArtifactAction,
  onCloseAction,
}: {
  artifact: ChatArtifact;
  artifacts: ChatArtifact[];
  onSelectArtifactAction: (artifact: ChatArtifact) => void;
  onCloseAction: () => void;
}) {
  const isImage = getArtifactPreviewKind(artifact) === "image";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <header className="flex min-w-0 flex-col gap-2 border-b px-3 py-3">
        <div className="flex min-w-0 items-center gap-2">
          {isImage ? (
            <ImageIcon aria-hidden="true" />
          ) : (
            <FileTextIcon aria-hidden="true" />
          )}
          <h2
            className="min-w-0 flex-1 truncate text-sm font-semibold"
            title={artifact.filename}
          >
            {artifact.filename}
          </h2>
          <span className="shrink-0 text-xs text-muted-foreground">
            {formatBytes(artifact.size)}
          </span>
          <a
            aria-label="Download original file"
            className={buttonVariants({ size: "icon-sm", variant: "ghost" })}
            href={`${artifact.url}?download=1`}
          >
            <DownloadIcon aria-hidden="true" />
          </a>
          <Button
            aria-label="Close artifact viewer"
            onClick={onCloseAction}
            size="icon-sm"
            variant="ghost"
          >
            <XIcon aria-hidden="true" />
          </Button>
        </div>
        {artifacts.length > 1 && (
          <nav
            aria-label="Open artifacts"
            className="flex min-w-0 gap-1 overflow-x-auto pb-0.5"
          >
            {artifacts.map((item) => (
              <Button
                aria-current={item.id === artifact.id ? "page" : undefined}
                className="max-w-48 shrink-0"
                key={item.id}
                onClick={() => onSelectArtifactAction(item)}
                size="sm"
                title={item.filename}
                variant={item.id === artifact.id ? "secondary" : "ghost"}
              >
                <span className="truncate">{item.filename}</span>
              </Button>
            ))}
          </nav>
        )}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <ArtifactPreview artifact={artifact} />
      </div>
    </div>
  );
}

export function ChatArtifactViewer({
  artifact,
  artifacts,
  onSelectArtifactAction,
  onCloseAction,
}: {
  artifact: ChatArtifact | null;
  artifacts: ChatArtifact[];
  onSelectArtifactAction: (artifact: ChatArtifact) => void;
  onCloseAction: () => void;
}) {
  const [isNarrowScreen, setIsNarrowScreen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setIsNarrowScreen(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <>
      {artifact && (
        <aside
          aria-label="Artifact preview"
          className="hidden min-h-0 w-[min(44vw,38rem)] shrink-0 flex-col border-l md:flex"
        >
          <ArtifactPanel
            artifact={artifact}
            artifacts={artifacts}
            onCloseAction={onCloseAction}
            onSelectArtifactAction={onSelectArtifactAction}
          />
        </aside>
      )}
      <Dialog
        onOpenChange={(open) => !open && onCloseAction()}
        open={Boolean(artifact) && isNarrowScreen}
      >
        {artifact && (
          <DialogContent
            className="fixed inset-0 top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 bg-background p-0 sm:max-w-none md:hidden"
            showCloseButton={false}
          >
            <DialogHeader className="sr-only">
              <DialogTitle>Artifact preview</DialogTitle>
              <DialogDescription>
                Preview {artifact.filename}. The conversation stays open behind
                this view.
              </DialogDescription>
            </DialogHeader>
            <ArtifactPanel
              artifact={artifact}
              artifacts={artifacts}
              onCloseAction={onCloseAction}
              onSelectArtifactAction={onSelectArtifactAction}
            />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
