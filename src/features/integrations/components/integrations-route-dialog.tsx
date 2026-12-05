"use client";

import { useRouter } from "next/navigation";
import { IntegrationsDialog } from "@/features/integrations/components/integrations-dialog";
import type { IntegrationCallbackStatus } from "@/features/integrations/schema";

type IntegrationsRouteDialogProps = {
  status?: IntegrationCallbackStatus;
};

export function IntegrationsRouteDialog({
  status,
}: IntegrationsRouteDialogProps) {
  const router = useRouter();

  return (
    <IntegrationsDialog
      onOpenChange={(open) => {
        if (!open) {
          router.replace("/dashboard");
        }
      }}
      open
      status={status}
    />
  );
}
