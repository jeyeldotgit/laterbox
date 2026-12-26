import { vector } from '@electric-sql/pglite-pgvector'
import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'

const migrations = new URL('../../supabase/migrations/', import.meta.url)

// Minimal Supabase platform objects. Apply the application's actual migrations,
// including its role grants, triggers and row-level security policies.
export async function createDatabase() {
  const db = new PGlite({ extensions: { vector } })
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      alter default privileges in schema public grant all on tables to service_role;
      alter default privileges in schema public grant all on sequences to service_role;
      create schema extensions;
      grant usage on schema extensions to authenticated, service_role;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated, service_role;
      create schema storage;
      create table storage.buckets (
        id text primary key, name text, public boolean,
        file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (bucket_id text, name text);
      create function storage.foldername(text) returns text[] language sql as $$
        select string_to_array($1, '/')
      $$;
    `)
    for (const file of (await readdir(migrations)).sort()) {
      if (file.endsWith('.sql')) await db.exec(await readFile(new URL(file, migrations), 'utf8'))
    }
    await db.exec(`
      insert into auth.users(id) values
        ('11111111-1111-1111-1111-111111111111'),
        ('22222222-2222-2222-2222-222222222222');
      insert into public.profiles(user_id) select id from auth.users;
    `)
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
