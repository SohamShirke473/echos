"use client";

import { useEffect, useState } from "react";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldTitle,
} from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { updateBotSandboxToolsAccess } from "@/features/bots/actions";

type BotSandboxAccessProps = {
  botId: string;
  initialEnabled: boolean;
  open: boolean;
};

export function BotSandboxAccess({
  botId,
  initialEnabled,
  open,
}: BotSandboxAccessProps) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    setEnabled(initialEnabled);
    setError(null);
  }, [initialEnabled, open]);

  async function toggleAccess(nextEnabled: boolean) {
    setPending(true);
    setError(null);

    try {
      const result = await updateBotSandboxToolsAccess(botId, nextEnabled);
      if (!result.success) {
        setError(result.error);
        return;
      }

      setEnabled(nextEnabled);
    } catch {
      setError(
        "We couldn’t update sandbox access. Check your connection and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby="bot-sandbox-access-heading"
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium" id="bot-sandbox-access-heading">
          Sandbox tools
        </h3>
        <p className="text-sm text-muted-foreground">
          Allow this bot to run commands and work with files in its isolated
          chat workspace. The deployment’s sandbox rollout flag must also be
          enabled.
        </p>
      </div>

      <Field className="items-center" orientation="horizontal">
        <FieldContent>
          <FieldTitle>Allow sandbox access</FieldTitle>
          <FieldDescription>
            Access is limited to the sandbox workspace. The bot cannot use it to
            send, post, purchase, or make changes to external services.
          </FieldDescription>
        </FieldContent>
        <Switch
          aria-label="Allow this bot to use sandbox tools"
          checked={enabled}
          disabled={pending}
          onCheckedChange={(checked) => void toggleAccess(checked)}
        />
      </Field>

      {pending && (
        <output className="text-sm text-muted-foreground" aria-live="polite">
          Saving sandbox access…
        </output>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
