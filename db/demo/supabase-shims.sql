-- Minimal Auth and Storage interfaces for an isolated stock Postgres test.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema storage;

create table auth.users (
  id uuid primary key,
  email text,
  aud text,
  role text
);
create function auth.uid() returns uuid language sql stable
as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'sub')::uuid $$;
grant usage on schema auth to authenticated;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  bucket_id text not null references storage.buckets (id),
  name text not null
);
create function storage.foldername(name text) returns text[] language sql immutable
as $$
  select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1]
$$;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select, insert, update, delete on storage.objects to authenticated;
