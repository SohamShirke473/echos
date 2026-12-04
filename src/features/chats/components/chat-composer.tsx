"use client";

import type { ChatStatus } from "ai";
import { ArrowUpIcon, CircleAlertIcon, SquareIcon, XIcon } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";

type ChatComposerProps = {
  botName: string;
  status: ChatStatus;
  error: Error | undefined;
  onSend: (text: string) => void;
  onStop: () => void;
  onClearError: () => void;
};

export function ChatComposer({
  botName,
  status,
  error,
  onSend,
  onStop,
  onClearError,
}: ChatComposerProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isBusy = status === "submitted" || status === "streaming";

  function submit() {
    const text = input.trim();

    if (!text || isBusy) {
      return;
    }

    setInput("");
    onSend(text);
    textareaRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <div className="px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        {error && (
          <Alert variant="destructive" className="rounded-2xl">
            <CircleAlertIcon aria-hidden="true" />
            <AlertTitle>Something went wrong</AlertTitle>
            <AlertDescription>
              The bot couldn&apos;t respond. Please try again.
            </AlertDescription>
            <AlertAction>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Dismiss error"
                onClick={onClearError}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </AlertAction>
          </Alert>
        )}

        <form onSubmit={handleSubmit}>
          <InputGroup className="dashboard-composer rounded-2xl border-border/80 bg-card p-1.5">
            <InputGroupTextarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              aria-label={`Message ${botName}`}
              placeholder={`Message ${botName}…`}
              className="max-h-40 min-h-14 px-3 py-2.5 text-base md:text-sm"
            />
            <InputGroupAddon align="block-end" className="pt-1">
              {isBusy ? (
                <InputGroupButton
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  className="ml-auto rounded-full"
                  aria-label="Stop generating"
                  onClick={onStop}
                >
                  <SquareIcon aria-hidden="true" className="fill-current" />
                </InputGroupButton>
              ) : (
                <InputGroupButton
                  type="submit"
                  variant="default"
                  size="icon-sm"
                  className="ml-auto rounded-full"
                  aria-label="Send message"
                  disabled={!input.trim()}
                >
                  <ArrowUpIcon aria-hidden="true" />
                </InputGroupButton>
              )}
            </InputGroupAddon>
          </InputGroup>
        </form>

        <p className="text-center text-xs text-muted-foreground">
          Enter to send · Shift + Enter for a new line
        </p>
      </div>
    </div>
  );
}
