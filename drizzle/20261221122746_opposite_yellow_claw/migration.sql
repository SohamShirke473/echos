DROP INDEX "messages_channel_id_position_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "messages_channel_id_position_idx" ON "messages" ("channel_id","position");