import { Client } from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const name = '202612060001_site_facebook_url';
const sql = await readFile(`prisma/migrations/${name}/migration.sql`, 'utf8');
const checksum = createHash('sha256').update(sql).digest('hex');
const client = new Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const existing = await client.query('select finished_at from _prisma_migrations where migration_name=$1', [name]);
  if (!existing.rows.some((row) => row.finished_at)) {
    await client.query('ALTER TABLE "SiteSettings" ADD COLUMN IF NOT EXISTS "facebookUrl" VARCHAR(1000)');
    if (existing.rowCount) {
      await client.query('update _prisma_migrations set checksum=$1, finished_at=now(), logs=null, applied_steps_count=1 where migration_name=$2', [checksum, name]);
    } else {
      await client.query('insert into _prisma_migrations (id, checksum, migration_name, started_at, finished_at, applied_steps_count) values ($1,$2,$3,now(),now(),1)', [randomUUID(), checksum, name]);
    }
    console.log('Facebook profile migration applied.');
  } else {
    console.log('Facebook profile migration already applied.');
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
