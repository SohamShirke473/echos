export async function register() {
  if (process.env.NEXT_RUNTIME !== "edge" && !process.env.VERCEL) {
    const { getWorld } = await import("workflow/runtime");
    const world = await getWorld();
    await world.start?.();
  }
}
