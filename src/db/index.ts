import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { env } from "../lib/env";
import { chatRelations } from "./schema/chats";

const client = neon(env.DATABASE_URL);

export const db = drizzle({ client, relations: chatRelations });
