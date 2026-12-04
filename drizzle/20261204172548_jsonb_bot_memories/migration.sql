ALTER TABLE "bots" ALTER COLUMN "memory" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "bots" ALTER COLUMN "memory" SET DATA TYPE jsonb USING (
  CASE
    WHEN btrim("memory") = '' THEN '[]'::jsonb
    ELSE jsonb_build_array(
      jsonb_build_object(
        'id', 'mem_' || md5("id" || ':' || "memory"),
        'content', btrim("memory"),
        'type', 'fact',
        'metadata', jsonb_build_object(
          'chat_id', NULL,
          'message_id', NULL,
          'confidence', 0.5,
          'importance', 0.5
        ),
        'created_at', to_char("created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'updated_at', to_char("updated_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
      )
    )
  END
);--> statement-breakpoint
ALTER TABLE "bots" ALTER COLUMN "memory" SET DEFAULT '[]';