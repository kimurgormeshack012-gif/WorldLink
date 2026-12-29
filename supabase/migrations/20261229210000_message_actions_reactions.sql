-- Message actions: replies, reactions, and safe sender-only unsend.
alter table public.messages
  add column if not exists reply_to_message_id uuid references public.messages(id) on delete set null;

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('❤️','😂','😮','😢','👍','🔥')),
  created_at timestamptz not null default now(),
  unique (message_id, user_id)
);

alter table public.message_reactions enable row level security;

drop policy if exists "Conversation members can view message reactions" on public.message_reactions;
create policy "Conversation members can view message reactions"
on public.message_reactions for select to authenticated
using (exists (
  select 1 from public.messages m
  join public.conversation_participants cp on cp.conversation_id = m.conversation_id
  where m.id = message_reactions.message_id and cp.user_id = auth.uid()
));

drop policy if exists "Users can add their own message reactions" on public.message_reactions;
create policy "Users can add their own message reactions"
on public.message_reactions for insert to authenticated
with check (user_id = auth.uid() and exists (
  select 1 from public.messages m
  join public.conversation_participants cp on cp.conversation_id = m.conversation_id
  where m.id = message_reactions.message_id and cp.user_id = auth.uid()
));

drop policy if exists "Users can change their own message reactions" on public.message_reactions;
create policy "Users can change their own message reactions"
on public.message_reactions for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid() and exists (
  select 1 from public.messages m
  join public.conversation_participants cp on cp.conversation_id = m.conversation_id
  where m.id = message_reactions.message_id and cp.user_id = auth.uid()
));

drop policy if exists "Users can remove their own message reactions" on public.message_reactions;
create policy "Users can remove their own message reactions"
on public.message_reactions for delete to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can unsend their own messages" on public.messages;
create policy "Users can unsend their own messages"
on public.messages for delete to authenticated
using (sender_id = auth.uid() and exists (
  select 1 from public.conversation_participants cp
  where cp.conversation_id = messages.conversation_id and cp.user_id = auth.uid()
));
