import mysql from "mysql2/promise";
import { existsSync } from "node:fs";

const envFile = new URL("./.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const { DB_USER, DB_PASSWORD } = process.env;
if (!DB_USER || DB_PASSWORD === undefined) {
  throw new Error("Set DB_USER and DB_PASSWORD in the environment or .env");
}

const settings = {
  user: DB_USER,
  password: DB_PASSWORD,
  database: process.env.DB_NAME || "system_design"
};

// Route writes here. Read here too when the caller needs to see a write immediately.
export const primary = mysql.createPool({
  ...settings,
  host: process.env.DB_PRIMARY_HOST || "localhost",
  port: Number(process.env.DB_PRIMARY_PORT || 3306)
});

// Replication runs inside MySQL. Reads through this pool can lag behind the primary.
export const replica = mysql.createPool({
  ...settings,
  host: process.env.DB_REPLICA_HOST || "localhost",
  port: Number(process.env.DB_REPLICA_PORT || 3307)
});
