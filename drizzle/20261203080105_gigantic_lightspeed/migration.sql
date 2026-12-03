CREATE TABLE "bots" (
	"id" text PRIMARY KEY,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"avatar" text NOT NULL,
	"memory" text DEFAULT '' NOT NULL
);
