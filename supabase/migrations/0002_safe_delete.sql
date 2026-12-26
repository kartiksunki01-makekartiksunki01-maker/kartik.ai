-- Supabase blocks DELETE without WHERE through the API (pg_safeupdate).
create or replace function public.shri_admin_setup(p_code text, p_username text, p_password text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user text := lower(btrim(coalesce(p_username, ''))); v_pw text; v_admin uuid;
begin
  if not app.rate('setup:' || coalesce(p_ip, 'none'), 5, 3600) then return app.err('RATE_LIMIT'); end if;
  if exists (select 1 from app.admins) then return app.err('ADMIN_EXISTS'); end if;
  if not exists (select 1 from app.admin_setup where code_hash = app.hash_token(btrim(coalesce(p_code, ''))) and expires_at > now()) then
    return app.err('INVALID_SETUP_CODE');
  end if;
  if v_user !~ '^[a-z0-9_.-]{3,32}$' then return app.err('INVALID_USERNAME'); end if;
  v_pw := app.check_password(p_password);
  if v_pw is not null then return app.err(v_pw); end if;
  if char_length(p_password) < 10 then return app.err('WEAK_PASSWORD'); end if;
  insert into app.admins(username, password_hash) values (v_user, extensions.crypt(p_password, extensions.gen_salt('bf', 12)))
  returning id into v_admin;
  delete from app.admin_setup where code_hash is not null;
  return jsonb_build_object('ok', true, 'token', app.new_session(null, v_admin, interval '12 hours'));
end $$;
