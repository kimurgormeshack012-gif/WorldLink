create or replace function public.worldlink_start_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_conversation_id uuid;
begin
  if v_user_id is null then
    raise exception 'You must be signed in to start a conversation';
  end if;
  if p_other_user_id is null or p_other_user_id = v_user_id then
    raise exception 'Choose another WorldLink member';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_other_user_id) then
    raise exception 'That account could not be found';
  end if;
  if not private.worldlink_can_message(p_other_user_id) then
    raise exception 'This member is not accepting messages from your account';
  end if;

  select cp.conversation_id into v_conversation_id
  from public.conversation_participants cp
  where cp.user_id in (v_user_id, p_other_user_id)
  group by cp.conversation_id
  having count(*) = 2
     and count(*) filter (where cp.user_id = v_user_id) = 1
     and count(*) filter (where cp.user_id = p_other_user_id) = 1
  limit 1;

  if v_conversation_id is null then
    insert into public.conversations default values
    returning id into v_conversation_id;
    insert into public.conversation_participants (conversation_id, user_id)
    values (v_conversation_id, v_user_id), (v_conversation_id, p_other_user_id);
  end if;

  return v_conversation_id;
end;
$$;

revoke all on function public.worldlink_start_conversation(uuid) from public, anon;
grant execute on function public.worldlink_start_conversation(uuid) to authenticated;
