export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && !process.env.VERCEL) {
    const { join } = await import("node:path");
    const { sql } = await import("drizzle-orm");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const { db } = await import("@/db");
    const { env } = await import("@/env");

    // Ensure pgvector and app schema migrations are applied before starting.
    await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);
    await migrate(db, { migrationsFolder: join(process.cwd(), "drizzle") });

    // Ensure Next.js standalone file tracing includes @workflow/world-postgres
    // and its transitive dependencies, which workflow/runtime loads dynamically.
    const { migrateDatabase } = await import("@workflow/world-postgres");
    const workflowUrl = env.WORKFLOW_POSTGRES_URL ?? env.DATABASE_URL;
    await migrateDatabase(workflowUrl);

    const { getWorld } = await import("workflow/runtime");
    const world = await getWorld();
    await world.start?.();
  }
}
