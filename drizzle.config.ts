import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

// En local sans TURSO_DATABASE_URL : fichier SQLite local.db
export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL || 'file:local.db',
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
});
