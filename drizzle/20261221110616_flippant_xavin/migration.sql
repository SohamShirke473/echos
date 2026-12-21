CREATE TYPE "connection_status" AS ENUM('pending', 'active', 'expired', 'failed');--> statement-breakpoint
CREATE TYPE "memory_category" AS ENUM('fact', 'preference', 'goal', 'instruction', 'context', 'decision');--> statement-breakpoint
CREATE TABLE "bot_connections" (
	"bot_id" uuid,
	"connection_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bot_connections_pkey" PRIMARY KEY("bot_id","connection_id")
);
--> statement-breakpoint
CREATE TABLE "channel_bots" (
	"channel_id" uuid,
	"bot_id" uuid,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "channel_bots_pkey" PRIMARY KEY("channel_id","bot_id")
);
--> statement-breakpoint
CREATE TABLE "channels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"type" text DEFAULT 'dm' NOT NULL,
	"name" text,
	"default_bot_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"toolkit_slug" text NOT NULL,
	"display_name" text NOT NULL,
	"logo_url" text,
	"composio_connected_account_id" text,
	"composio_auth_config_id" text,
	"status" "connection_status" DEFAULT 'pending'::"connection_status" NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"bot_id" uuid NOT NULL,
	"source_channel_id" uuid,
	"source_message_id" text,
	"content" text NOT NULL,
	"category" "memory_category" DEFAULT 'fact'::"memory_category" NOT NULL,
	"embedding" vector(768),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" text PRIMARY KEY,
	"channel_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"role" text NOT NULL,
	"sender_user_id" text,
	"sender_bot_id" uuid,
	"parts" jsonb NOT NULL,
	"mentioned_bot_ids" jsonb DEFAULT '[]' NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bot_connections_connection_id_idx" ON "bot_connections" ("connection_id");--> statement-breakpoint
CREATE INDEX "channels_owner_id_idx" ON "channels" ("owner_id");--> statement-breakpoint
CREATE INDEX "connections_owner_id_idx" ON "connections" ("owner_id");--> statement-breakpoint
CREATE INDEX "connections_owner_toolkit_idx" ON "connections" ("owner_id","toolkit_slug");--> statement-breakpoint
CREATE UNIQUE INDEX "connections_composio_account_id_idx" ON "connections" ("composio_connected_account_id");--> statement-breakpoint
CREATE INDEX "memories_owner_id_idx" ON "memories" ("owner_id");--> statement-breakpoint
CREATE INDEX "memories_owner_bot_idx" ON "memories" ("owner_id","bot_id");--> statement-breakpoint
CREATE INDEX "memories_embedding_hnsw_idx" ON "memories" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "messages_channel_id_position_idx" ON "messages" ("channel_id","position");--> statement-breakpoint
ALTER TABLE "bot_connections" ADD CONSTRAINT "bot_connections_bot_id_bots_id_fkey" FOREIGN KEY ("bot_id") REFERENCES "bots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "bot_connections" ADD CONSTRAINT "bot_connections_connection_id_connections_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "connections"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channel_bots" ADD CONSTRAINT "channel_bots_channel_id_channels_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channel_bots" ADD CONSTRAINT "channel_bots_bot_id_bots_id_fkey" FOREIGN KEY ("bot_id") REFERENCES "bots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channels" ADD CONSTRAINT "channels_default_bot_id_bots_id_fkey" FOREIGN KEY ("default_bot_id") REFERENCES "bots"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_bot_id_bots_id_fkey" FOREIGN KEY ("bot_id") REFERENCES "bots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_source_channel_id_channels_id_fkey" FOREIGN KEY ("source_channel_id") REFERENCES "channels"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_source_message_id_messages_id_fkey" FOREIGN KEY ("source_message_id") REFERENCES "messages"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_channel_id_channels_id_fkey" FOREIGN KEY ("channel_id") REFERENCES "channels"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_bot_id_bots_id_fkey" FOREIGN KEY ("sender_bot_id") REFERENCES "bots"("id") ON DELETE SET NULL;