CREATE TYPE "artifact_kind" AS ENUM('document', 'screenshot', 'other', 'internal_screen');--> statement-breakpoint
CREATE TYPE "sandbox_session_state" AS ENUM('running', 'paused', 'destroyed', 'expired');--> statement-breakpoint
CREATE TYPE "sandbox_tool_run_state" AS ENUM('pending', 'running', 'completed', 'failed', 'uncertain');--> statement-breakpoint
CREATE TABLE "artifacts" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"chat_id" text NOT NULL,
	"message_id" text,
	"object_key" text NOT NULL UNIQUE,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"checksum" text NOT NULL,
	"kind" "artifact_kind" DEFAULT 'other'::"artifact_kind" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sandbox_sessions" (
	"id" text PRIMARY KEY,
	"chat_id" text NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"provider_session_id" text NOT NULL,
	"state" "sandbox_session_state" DEFAULT 'running'::"sandbox_session_state" NOT NULL,
	"desktop_enabled" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sandbox_tool_runs" (
	"id" text PRIMARY KEY,
	"chat_id" text NOT NULL,
	"user_id" text NOT NULL,
	"assistant_message_id" text NOT NULL,
	"tool_call_id" text NOT NULL,
	"operation" text NOT NULL,
	"state" "sandbox_tool_run_state" DEFAULT 'pending'::"sandbox_tool_run_state" NOT NULL,
	"input" jsonb NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "artifacts_user_chat_created_at_idx" ON "artifacts" ("user_id","chat_id","created_at");--> statement-breakpoint
CREATE INDEX "artifacts_message_id_idx" ON "artifacts" ("message_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sandbox_sessions_chat_id_idx" ON "sandbox_sessions" ("chat_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sandbox_sessions_provider_session_id_idx" ON "sandbox_sessions" ("provider","provider_session_id");--> statement-breakpoint
CREATE INDEX "sandbox_sessions_user_id_idx" ON "sandbox_sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "sandbox_sessions_state_expires_at_idx" ON "sandbox_sessions" ("state","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sandbox_tool_runs_message_call_idx" ON "sandbox_tool_runs" ("assistant_message_id","tool_call_id");--> statement-breakpoint
CREATE INDEX "sandbox_tool_runs_chat_created_at_idx" ON "sandbox_tool_runs" ("chat_id","created_at");--> statement-breakpoint
CREATE INDEX "sandbox_tool_runs_state_idx" ON "sandbox_tool_runs" ("state");--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sandbox_sessions" ADD CONSTRAINT "sandbox_sessions_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sandbox_tool_runs" ADD CONSTRAINT "sandbox_tool_runs_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;