-- DubTogether MVP schema. Run this entire file in Supabase SQL Editor.
-- Uses dub_* names so it does not overwrite any existing rooms/players tables.
create table if not exists public.dub_rooms (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  host_id text not null,
  clip_url text,
  clip_name text,
  clip_start numeric default 0,
  clip_end numeric,
  created_at timestamptz not null default now()
);
create table if not exists public.dub_players (
  room_code text not null references public.dub_rooms(code) on delete cascade,
  player_id text not null,
  display_name text not null,
  role text default '',
  joined_at timestamptz not null default now(),
  primary key (room_code, player_id)
);
create table if not exists public.dub_recordings (
  id bigint generated always as identity primary key,
  room_code text not null references public.dub_rooms(code) on delete cascade,
  player_id text not null,
  display_name text not null,
  role text,
  object_path text not null,
  created_at timestamptz not null default now(),
  unique(room_code, player_id)
);
create table if not exists public.dub_votes (
  room_code text not null references public.dub_rooms(code) on delete cascade,
  voter_id text not null,
  target_id text not null,
  created_at timestamptz not null default now(),
  primary key(room_code, voter_id)
);

alter table public.dub_rooms enable row level security;
alter table public.dub_players enable row level security;
alter table public.dub_recordings enable row level security;
alter table public.dub_votes enable row level security;

drop policy if exists "dub rooms public prototype access" on public.dub_rooms;
create policy "dub rooms public prototype access" on public.dub_rooms for all to anon, authenticated using (true) with check (true);
drop policy if exists "dub players public prototype access" on public.dub_players;
create policy "dub players public prototype access" on public.dub_players for all to anon, authenticated using (true) with check (true);
drop policy if exists "dub recordings public prototype access" on public.dub_recordings;
create policy "dub recordings public prototype access" on public.dub_recordings for all to anon, authenticated using (true) with check (true);
drop policy if exists "dub votes public prototype access" on public.dub_votes;
create policy "dub votes public prototype access" on public.dub_votes for all to anon, authenticated using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dub-audio', 'dub-audio', true, 15728640, array['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav'])
on conflict (id) do update set public = true, file_size_limit = 15728640;

drop policy if exists "dub audio public read" on storage.objects;
create policy "dub audio public read" on storage.objects for select to anon, authenticated using (bucket_id = 'dub-audio');
drop policy if exists "dub audio public upload" on storage.objects;
create policy "dub audio public upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'dub-audio');
drop policy if exists "dub audio public update" on storage.objects;
create policy "dub audio public update" on storage.objects for update to anon, authenticated using (bucket_id = 'dub-audio') with check (bucket_id = 'dub-audio');
