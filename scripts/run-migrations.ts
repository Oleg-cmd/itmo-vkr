import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import 'dotenv/config';

const pool = new Pool({
  host: process.env['DB_HOST'] ?? 'localhost',
  port: parseInt(process.env['DB_PORT'] ?? '5432', 10),
  database: process.env['DB_NAME'],
  user: process.env['DB_USER'],
  password: process.env['DB_PASSWORD'],
});

async function runMigrations(): Promise<void> {
  const client = await pool.connect();

  try {
    // Create schema_migrations table first (idempotent)
    const bootstrapSql = fs.readFileSync(
      path.join(__dirname, '../migrations/000_schema_migrations.sql'),
      'utf8',
    );
    await client.query(bootstrapSql);

    // Find all migration files sorted by filename
    const migrationsDir = path.join(__dirname, '../migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql') && f !== '000_schema_migrations.sql')
      .sort();

    for (const file of files) {
      // Skip if already applied
      const applied = await client.query(
        'SELECT 1 FROM public.schema_migrations WHERE filename = $1',
        [file],
      );

      if (applied.rows.length > 0) {
        process.stdout.write(`  skip: ${file}\n`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      await client.query('BEGIN');
      await client.query(sql);
      await client.query(
        'INSERT INTO public.schema_migrations (filename) VALUES ($1)',
        [file],
      );
      await client.query('COMMIT');

      process.stdout.write(`  applied: ${file}\n`);
    }

    process.stdout.write('Migrations complete.\n');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    process.stderr.write(`Migration failed: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runMigrations().catch((err) => {
  process.stderr.write(`Unhandled error: ${err}\n`);
  process.exit(1);
});
