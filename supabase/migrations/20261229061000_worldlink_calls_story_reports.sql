create table if not exists public.worldlink_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_online boolean not null default false,
  last_seen timestamptz not null default now()
);
alter table public.worldlink_presence enable row level security;
drop policy if exists "Presence visible to authenticated users" on public.worldlink_presence;
create policy "Presence visible to authenticated users" on public.worldlink_presence
  for select to authenticated using (true);
drop policy if exists "Users update own presence" on public.worldlink_presence;
create policy "Users update own presence" on public.worldlink_presence
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.worldlink_call_history (
  id uuid primary key default gen_random_uuid(),
  call_id text not null unique,
  conversation_id uuid references public.conversations(id) on delete set null,
  caller_id uuid not null references auth.users(id) on delete cascade,
  callee_id uuid references auth.users(id) on delete set null,
  call_type text not null check (call_type in ('audio','video')),
  channel_name text not null,
  status text not null default 'initiated'
    check (status in ('initiated','answered','missed','declined','ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
alter table public.worldlink_call_history enable row level security;
drop policy if exists "Call participants read history" on public.worldlink_call_history;
create policy "Call participants read history" on public.worldlink_call_history for select to authenticated
using (auth.uid() = caller_id or auth.uid() = callee_id or exists (
  select 1 from public.conversation_participants cp
  where cp.conversation_id = worldlink_call_history.conversation_id and cp.user_id = auth.uid()
));
drop policy if exists "Users create own calls" on public.worldlink_call_history;
create policy "Users create own calls" on public.worldlink_call_history for insert to authenticated
with check (auth.uid() = caller_id);
drop policy if exists "Call participants update history" on public.worldlink_call_history;
create policy "Call participants update history" on public.worldlink_call_history for update to authenticated
using (auth.uid() = caller_id or auth.uid() = callee_id or exists (
  select 1 from public.conversation_participants cp
  where cp.conversation_id = worldlink_call_history.conversation_id and cp.user_id = auth.uid()
))
with check (auth.uid() = caller_id or auth.uid() = callee_id or exists (
  select 1 from public.conversation_participants cp
  where cp.conversation_id = worldlink_call_history.conversation_id and cp.user_id = auth.uid()
));

create table if not exists public.worldlink_story_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  reason text not null default 'inappropriate',
  details text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
alter table public.worldlink_story_reports enable row level security;
drop policy if exists "Users can report stories" on public.worldlink_story_reports;
create policy "Users can report stories" on public.worldlink_story_reports for insert to authenticated
with check (auth.uid() = reporter_id);
drop policy if exists "Users can view own story reports" on public.worldlink_story_reports;
create policy "Users can view own story reports" on public.worldlink_story_reports for select to authenticated
using (auth.uid() = reporter_id);

drop policy if exists "WorldLink call participants receive broadcasts" on realtime.messages;
create policy "WorldLink call participants receive broadcasts" on realtime.messages for select to authenticated
using (exists (
  select 1 from public.conversation_participants cp
  where cp.user_id = auth.uid()
    and realtime.topic() = 'conversation:' || cp.conversation_id::text || ':calls'
));
drop policy if exists "WorldLink call participants send broadcasts" on realtime.messages;
create policy "WorldLink call participants send broadcasts" on realtime.messages for insert to authenticated
with check (exists (
  select 1 from public.conversation_participants cp
  where cp.user_id = auth.uid()
    and realtime.topic() = 'conversation:' || cp.conversation_id::text || ':calls'
));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'worldlink_call_history'
  ) then
    alter publication supabase_realtime add table public.worldlink_call_history;
  end if;
end $$;
