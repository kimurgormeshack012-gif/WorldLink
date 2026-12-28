create table if not exists public.worldlink_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_online boolean not null default false,
  last_seen timestamptz not null default now()
);

alter table public.worldlink_presence enable row level security;

drop policy if exists "Presence visible to authenticated users"
on public.worldlink_presence;

create policy "Presence visible to authenticated users"
on public.worldlink_presence for select
to authenticated using (true);

drop policy if exists "Users update own presence"
on public.worldlink_presence;

create policy "Users update own presence"
on public.worldlink_presence for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create table if not exists public.worldlink_call_history (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete set null,
  caller_id uuid not null references auth.users(id) on delete cascade,
  call_type text not null check (call_type in ('audio','video')),
  call_mode text not null default 'one_to_one'
    check (call_mode in ('one_to_one','group')),
  status text not null default 'initiated'
    check (status in ('initiated','answered','missed','declined','ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

alter table public.worldlink_call_history enable row level security;

drop policy if exists "Call participants read history"
on public.worldlink_call_history;

create policy "Call participants read history"
on public.worldlink_call_history for select
to authenticated
using (
  auth.uid() = caller_id
  or exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = worldlink_call_history.conversation_id
      and cp.user_id = auth.uid()
  )
);

drop policy if exists "Users create own calls"
on public.worldlink_call_history;

create policy "Users create own calls"
on public.worldlink_call_history for insert
to authenticated
with check (auth.uid() = caller_id);

drop policy if exists "Call participants update history"
on public.worldlink_call_history;

create policy "Call participants update history"
on public.worldlink_call_history for update
to authenticated
using (
  auth.uid() = caller_id
  or exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = worldlink_call_history.conversation_id
      and cp.user_id = auth.uid()
  )
)
with check (
  auth.uid() = caller_id
  or exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = worldlink_call_history.conversation_id
      and cp.user_id = auth.uid()
  )
);
