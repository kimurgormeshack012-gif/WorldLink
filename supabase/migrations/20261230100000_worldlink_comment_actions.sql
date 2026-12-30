-- Shared comment actions for post comments and reel comments.
alter table public.comments
  add column if not exists reply_to_comment_id uuid
  references public.comments(id) on delete set null;

create table if not exists public.reel_comments (
  id uuid primary key default gen_random_uuid(),
  reel_id uuid not null references public.reels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 2000),
  reply_to_comment_id uuid references public.reel_comments(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists reel_comments_reel_created_idx
  on public.reel_comments(reel_id, created_at);

alter table public.reel_comments enable row level security;
drop policy if exists "Authenticated users can read reel comments" on public.reel_comments;
create policy "Authenticated users can read reel comments"
  on public.reel_comments for select to authenticated using (true);
drop policy if exists "Users can create their own reel comments" on public.reel_comments;
create policy "Users can create their own reel comments"
  on public.reel_comments for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can delete their own reel comments" on public.reel_comments;
create policy "Users can delete their own reel comments"
  on public.reel_comments for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.worldlink_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid references public.comments(id) on delete cascade,
  reel_comment_id uuid references public.reel_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like','dislike')),
  created_at timestamptz not null default now(),
  constraint worldlink_comment_reaction_target_check
    check ((comment_id is not null)::int + (reel_comment_id is not null)::int = 1),
  unique (comment_id, user_id),
  unique (reel_comment_id, user_id)
);
alter table public.worldlink_comment_reactions enable row level security;
drop policy if exists "Authenticated users can read comment reactions" on public.worldlink_comment_reactions;
create policy "Authenticated users can read comment reactions"
  on public.worldlink_comment_reactions for select to authenticated using (true);
drop policy if exists "Users can add their own comment reactions" on public.worldlink_comment_reactions;
create policy "Users can add their own comment reactions"
  on public.worldlink_comment_reactions for insert to authenticated
  with check (auth.uid() = user_id);
drop policy if exists "Users can update their own comment reactions" on public.worldlink_comment_reactions;
create policy "Users can update their own comment reactions"
  on public.worldlink_comment_reactions for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can remove their own comment reactions" on public.worldlink_comment_reactions;
create policy "Users can remove their own comment reactions"
  on public.worldlink_comment_reactions for delete to authenticated
  using (auth.uid() = user_id);

revoke all on table public.reel_comments, public.worldlink_comment_reactions from anon;
grant select, insert, update, delete on table public.reel_comments, public.worldlink_comment_reactions to authenticated;

do $
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='reel_comments') then
    alter publication supabase_realtime add table public.reel_comments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='worldlink_comment_reactions') then
    alter publication supabase_realtime add table public.worldlink_comment_reactions;
  end if;
end $$;
