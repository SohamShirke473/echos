import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { chatMessage } from "@/inngest/functions/chat";
import { sandboxLifecycleReaper } from "@/inngest/functions/sandbox-lifecycle";
import {
  sandboxToolCancellationCleanup,
  sandboxToolWorker,
} from "@/inngest/functions/sandbox-tool";

export const maxDuration = 300;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    chatMessage,
    sandboxToolWorker,
    sandboxToolCancellationCleanup,
    sandboxLifecycleReaper,
  ],
});
