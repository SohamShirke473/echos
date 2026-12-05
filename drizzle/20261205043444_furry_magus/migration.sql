CREATE TYPE "connection_status" AS ENUM('INITIALIZING', 'INITIATED', 'ACTIVE', 'FAILED', 'EXPIRED', 'INACTIVE', 'REVOKED');--> statement-breakpoint
CREATE TABLE "bot_composio_sessions" (
	"bot_id" text PRIMARY KEY,
	"session_id" text NOT NULL,
	"signature" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bot_connections" (
	"bot_id" text,
	"connection_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_connections_pkey" PRIMARY KEY("bot_id","connection_id")
);
--> statement-breakpoint
CREATE TABLE "connections" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"toolkit_slug" text NOT NULL,
	"toolkit_name" text NOT NULL,
	"toolkit_logo" text,
	"connected_account_id" text NOT NULL,
	"auth_config_id" text,
	"status" "connection_status" DEFAULT 'INITIATED'::"connection_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bot_connections_connection_id_idx" ON "bot_connections" ("connection_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connections_user_toolkit_idx" ON "connections" ("user_id","toolkit_slug");--> statement-breakpoint
CREATE INDEX "connections_user_id_idx" ON "connections" ("user_id");--> statement-breakpoint
ALTER TABLE "bot_composio_sessions" ADD CONSTRAINT "bot_composio_sessions_bot_id_bots_id_fkey" FOREIGN KEY ("bot_id") REFERENCES "bots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_connections" ADD CONSTRAINT "bot_connections_bot_id_bots_id_fkey" FOREIGN KEY ("bot_id") REFERENCES "bots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_connections" ADD CONSTRAINT "bot_connections_connection_id_connections_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "connections"("id") ON DELETE CASCADE;