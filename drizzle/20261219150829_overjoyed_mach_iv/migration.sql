CREATE TABLE "bots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"job" text NOT NULL,
	"system_prompt" text NOT NULL,
	"avatar_seed" text NOT NULL,
	"avatar_style" text DEFAULT 'bottts-neutral' NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "bots_owner_id_idx" ON "bots" ("owner_id");--> statement-breakpoint
CREATE INDEX "bots_owner_id_is_archived_idx" ON "bots" ("owner_id","is_archived");