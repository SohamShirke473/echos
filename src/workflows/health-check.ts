async function runHealthCheckStep(message: string) {
  "use step";

  return {
    ok: true,
    echo: message,
    completedAt: new Date().toISOString(),
  };
}

export async function healthCheckWorkflow(message = "ping") {
  "use workflow";

  const result = await runHealthCheckStep(message);
  return result;
}
