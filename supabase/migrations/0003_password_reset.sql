-- Forgot password: emailed 6-digit codes, plus an admin reset.
-- shri_reset_start hands the code to the website server so it can email it, so it
-- also demands a server secret. Store only the hash, outside the repository:
--   insert into app.secrets values ('reset', app.hash_token('<RESET_SERVER_SECRET>'));

create table app.secrets (name text primary key, hash text not null);

create table app.password_resets (
  member_id uuid primary key references app.members(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0
);

alter table app.secrets enable row level security;
alter table app.password_resets enable row level security;

create or replace function app.find_member(p_identifier text) returns uuid
language sql stable set search_path = '' as $$
  select m.id from app.members m,
    lateral (select lower(btrim(coalesce(p_identifier, ''))) as v) x
  where case
    when position('@' in x.v) > 0 then m.email = x.v
    when x.v like 'shri-%' then m.user_code = upper(x.v)
    else m.mobile = app.norm_mobile(x.v)
  end
  limit 1
$$;
revoke all on function app.find_member(text) from public, anon, authenticated;

create or replace function public.shri_reset_start(p_secret text, p_identifier text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id text := lower(btrim(coalesce(p_identifier, '')));
  v_m app.members;
  b bytea; v_code text;
begin
  if not exists (select 1 from app.secrets where name = 'reset' and hash = app.hash_token(coalesce(p_secret, ''))) then
    return app.err('UNAUTHORIZED');
  end if;
  if not app.rate('forgot:ip:' || coalesce(p_ip, 'none'), 10, 3600) then return app.err('RATE_LIMIT'); end if;
  if not app.rate('forgot:id:' || v_id, 3, 900) then return app.err('RATE_LIMIT'); end if;
  select * into v_m from app.members where id = app.find_member(v_id);
  -- same answer for "no such account" and "no email", so accounts can't be probed
  if v_m.id is null or v_m.email is null then return jsonb_build_object('ok', true, 'send', false); end if;
  if not app.rate('forgot:m:' || v_m.id::text, 5, 3600) then return jsonb_build_object('ok', true, 'send', false); end if;
  b := extensions.gen_random_bytes(4);
  v_code := lpad((((get_byte(b, 0)::bigint << 24) + (get_byte(b, 1) << 16) + (get_byte(b, 2) << 8) + get_byte(b, 3)) % 1000000)::text, 6, '0');
  insert into app.password_resets(member_id, code_hash, expires_at)
  values (v_m.id, app.hash_token(v_m.id::text || v_code), now() + interval '10 minutes')
  on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0;
  return jsonb_build_object('ok', true, 'send', true, 'email', v_m.email, 'name', v_m.full_name, 'code', v_code);
end $$;

create or replace function public.shri_reset_confirm(p_identifier text, p_code text, p_new_password text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id text := lower(btrim(coalesce(p_identifier, '')));
  v_member uuid; v_r app.password_resets; v_m app.members; v_pw text;
begin
  if not app.rate('reset:ip:' || coalesce(p_ip, 'none'), 20, 900) then return app.err('RATE_LIMIT'); end if;
  if not app.rate('reset:id:' || v_id, 10, 900) then return app.err('RATE_LIMIT'); end if;
  v_pw := app.check_password(p_new_password);
  if v_pw is not null then return app.err(v_pw); end if;
  v_member := app.find_member(v_id);
  select * into v_r from app.password_resets where member_id = v_member for update;
  if v_r.member_id is null or v_r.expires_at <= now() or v_r.attempts >= 5 then return app.err('INVALID_CODE'); end if;
  if v_r.code_hash <> app.hash_token(v_member::text || btrim(coalesce(p_code, ''))) then
    update app.password_resets set attempts = attempts + 1 where member_id = v_member;
    return app.err('INVALID_CODE');
  end if;
  update app.members set password_hash = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10))
   where id = v_member returning * into v_m;
  delete from app.password_resets where member_id = v_member;
  delete from app.sessions where member_id = v_member;
  delete from app.rate_limits where key like 'login:id:%' and key in
    ('login:id:' || v_id, 'login:id:' || v_m.mobile, 'login:id:' || lower(v_m.user_code), 'login:id:' || coalesce(v_m.email, ''));
  return jsonb_build_object('ok', true, 'email', v_m.email, 'name', v_m.full_name);
end $$;

create or replace function public.shri_admin_reset_password(p_token text, p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_m app.members; b bytea; v_pw text := ''; i int;
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  b := extensions.gen_random_bytes(8);
  for i in 0..7 loop v_pw := v_pw || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1); end loop;
  v_pw := 'Ror' || v_pw || '7';
  update app.members set password_hash = extensions.crypt(v_pw, extensions.gen_salt('bf', 10))
   where id = p_member_id returning * into v_m;
  if v_m.id is null then return app.err('NOT_FOUND'); end if;
  delete from app.password_resets where member_id = p_member_id;
  delete from app.sessions where member_id = p_member_id;
  delete from app.rate_limits where key in
    ('login:id:' || v_m.mobile, 'login:id:' || lower(v_m.user_code), 'login:id:' || coalesce(v_m.email, ''));
  return jsonb_build_object('ok', true, 'password', v_pw, 'email', v_m.email, 'name', v_m.full_name);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.shri_reset_start(text,text,text)',
    'public.shri_reset_confirm(text,text,text,text)',
    'public.shri_admin_reset_password(text,uuid)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated, service_role', f);
  end loop;
end $$;
