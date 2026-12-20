"use client";

import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

function EchosMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="size-5 text-foreground"
    >
      <title>Echos</title>
      <rect
        x="2.5"
        y="6.5"
        width="4.5"
        height="11"
        rx="2.25"
        fill="currentColor"
      />
      <rect
        x="9.5"
        y="4"
        width="4.5"
        height="16"
        rx="2.25"
        fill="currentColor"
        opacity="0.58"
      />
      <rect
        x="16.5"
        y="7.5"
        width="4.5"
        height="9"
        rx="2.25"
        fill="currentColor"
        opacity="0.26"
      />
    </svg>
  );
}

export function LandingNavbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/70 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-4 px-6 sm:px-8">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-foreground"
          >
            <EchosMark />
            <span>Echos</span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-6 text-[13.5px] font-medium text-muted-foreground md:flex"
          >
            <a
              href="#agents"
              className="transition-colors duration-150 hover:text-foreground"
            >
              Agents
            </a>
            <a
              href="#capabilities"
              className="transition-colors duration-150 hover:text-foreground"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="transition-colors duration-150 hover:text-foreground"
            >
              How it works
            </a>
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <Suspense fallback={<div className="h-8 w-28" />}>
            <Show when="signed-out">
              <SignInButton mode="redirect">
                <button
                  type="button"
                  className="t-press hidden h-8.5 items-center justify-center rounded-full border border-border bg-background/80 px-3.5 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-muted/60 sm:inline-flex"
                >
                  Log in
                </button>
              </SignInButton>
              <SignUpButton mode="redirect">
                <button
                  type="button"
                  className="t-press inline-flex h-8.5 items-center justify-center rounded-full bg-foreground px-4 text-[13px] font-medium text-background hover:bg-foreground/90"
                >
                  Get started
                </button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <Link
                href="/dashboard"
                className="t-press inline-flex h-8.5 items-center justify-center rounded-full bg-foreground px-4 text-[13px] font-medium text-background hover:bg-foreground/90"
              >
                Open Workspace
              </Link>
              <UserButton />
            </Show>
          </Suspense>
        </div>
      </div>
    </header>
  );
}
