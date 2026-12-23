export async function register() {
  if (process.env.NEXT_RUNTIME !== "edge" && !process.env.VERCEL) {
    // Ensure Next.js standalone file tracing includes @workflow/world-postgres
    // and its transitive dependencies, which workflow/runtime loads dynamically.
    await import("@workflow/world-postgres");
    const { getWorld } = await import("workflow/runtime");
    const world = await getWorld();
    await world.start?.();
  }
}
