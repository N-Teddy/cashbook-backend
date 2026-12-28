import { join } from 'node:path';
import { DataSource } from 'typeorm';

// For the TypeORM command line only (pnpm migration:*). The running API builds its own
// connection in database.module.ts and applies pending migrations when it starts.
try {
  process.loadEnvFile();
} catch {
  // No .env file: the variables come from the environment.
}

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE ?? 'cashbook_db',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  entities: [join(__dirname, 'entities/*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations/*.{ts,js}')],
});
