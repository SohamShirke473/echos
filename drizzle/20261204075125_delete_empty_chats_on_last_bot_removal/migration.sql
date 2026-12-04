DELETE FROM "chats" AS c
WHERE NOT EXISTS (
  SELECT 1
  FROM "chat_members" AS cm
  WHERE cm."chat_id" = c."id"
);
--> statement-breakpoint
CREATE FUNCTION "delete_empty_chat_when_last_bot_removed"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM "chats"
  WHERE "id" = OLD."chat_id"
    AND NOT EXISTS (
      SELECT 1
      FROM "chat_members"
      WHERE "chat_id" = OLD."chat_id"
    );

  RETURN OLD;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "chat_members_delete_empty_chat"
AFTER DELETE ON "chat_members"
FOR EACH ROW
EXECUTE FUNCTION "delete_empty_chat_when_last_bot_removed"();