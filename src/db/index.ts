import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

neonConfig.webSocketConstructor = ws;

declare global {
  var __fastGamingPool: Pool | undefined;
  var __fastGamingDb: NeonDatabase<typeof schema> | undefined;
}

function createDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is missing.");
  }

  const pool =
    globalThis.__fastGamingPool ??
    new Pool({
      connectionString,
      max: 10,
    });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__fastGamingPool = pool;
  }

  const database =
    globalThis.__fastGamingDb ?? drizzle(pool, { schema });

  if (process.env.NODE_ENV !== "production") {
    globalThis.__fastGamingDb = database;
  }

  return database;
}

export const db = createDb();
export * from "./schema";
