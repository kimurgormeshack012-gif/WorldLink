create table if not exists public.worldlink_music_tracks (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('licensed_provider','artist_submission')),
  provider text,
  provider_track_id text,
  title text not null,
  artist_name text not null,
  album_name text,
  artwork_url text,
  preview_url text,
  audio_url text,
  duration_ms integer check (duration_ms is null or duration_ms > 0),
  territories text[] not null default '{}',
  allowed_surfaces text[] not null default '{}',
  master_use_allowed boolean not null default false,
  composition_sync_allowed boolean not null default false,
  ugc_use_allowed boolean not null default false,
  monetization_allowed boolean not null default false,
  license_reference text,
  license_expires_at timestamptz,
  status text not null default 'pending' check (status in ('pending','active','rejected','revoked','expired')),
  submitted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, provider, provider_track_id)
);
create index if not exists worldlink_music_tracks_active_idx on public.worldlink_music_tracks (status, source, title);
alter table public.worldlink_music_tracks enable row level security;
revoke all on public.worldlink_music_tracks from anon, authenticated;
grant select, insert on public.worldlink_music_tracks to authenticated;
drop policy if exists "Users can browse globally cleared music" on public.worldlink_music_tracks;
create policy "Users can browse globally cleared music" on public.worldlink_music_tracks for select to authenticated using (
 status='active' and territories @> array['*']::text[] and allowed_surfaces && array['post','reel','story']::text[]
 and master_use_allowed=true and composition_sync_allowed=true and ugc_use_allowed=true
 and (license_expires_at is null or license_expires_at > now())
);
drop policy if exists "Artists can submit their own tracks" on public.worldlink_music_tracks;
create policy "Artists can submit their own tracks" on public.worldlink_music_tracks for insert to authenticated with check (
 source='artist_submission' and status='pending' and submitted_by=(select auth.uid())
 and master_use_allowed=false and composition_sync_allowed=false and ugc_use_allowed=false and monetization_allowed=false
);
alter table public.posts add column if not exists music_provider text, add column if not exists music_track_id text, add column if not exists music_title text, add column if not exists music_artist text, add column if not exists music_album text, add column if not exists music_artwork_url text, add column if not exists music_preview_url text, add column if not exists music_start_ms integer, add column if not exists music_duration_ms integer, add column if not exists music_attribution text, add column if not exists music_license_id uuid references public.worldlink_music_tracks(id) on delete set null, add column if not exists music_license_territories text[] not null default '{}';
alter table public.stories add column if not exists music_license_id uuid references public.worldlink_music_tracks(id) on delete set null, add column if not exists music_license_territories text[] not null default '{}';
alter table public.reels add column if not exists music_license_id uuid references public.worldlink_music_tracks(id) on delete set null, add column if not exists music_license_territories text[] not null default '{}';
