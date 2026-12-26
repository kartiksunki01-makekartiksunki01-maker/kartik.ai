-- Shri.ai — minimal database for the free Supabase plan
-- Design: all tables live in a private "app" schema that the public API cannot see.
-- The website talks to the database ONLY through the shri_* functions below
-- (SECURITY DEFINER), so nobody can read or change tables directly with the public key.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
revoke all on schema app from public, anon, authenticated;

-- ---------- tables ----------
create table app.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table app.members (
  id uuid primary key default gen_random_uuid(),
  user_code text not null unique,
  full_name text not null check (char_length(full_name) between 2 and 80),
  mobile text not null unique check (mobile ~ '^[6-9][0-9]{9}$'),
  email text unique check (email is null or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  password_hash text not null,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now()
);

create table app.subscriptions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references app.members(id) on delete cascade,
  plan text not null default 'premium_monthly',
  amount_inr int not null default 59,
  status text not null default 'pending' check (status in ('pending','active','expired','suspended')),
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.admins (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_.-]{3,32}$'),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table app.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references app.members(id) on delete cascade,
  subscription_id uuid not null references app.subscriptions(id) on delete cascade,
  amount_inr int not null,
  upi_ref text unique check (upi_ref is null or upi_ref ~ '^[0-9]{12}$'),
  status text not null default 'pending' check (status in ('pending','successful','failed','expired')),
  note text,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references app.admins(id) on delete set null
);
create index payments_member_idx on app.payments(member_id, created_at desc);
create index payments_status_idx on app.payments(status, created_at desc);
-- only one open (pending) payment per member: blocks duplicate transactions
create unique index payments_one_open on app.payments(member_id) where status = 'pending';

create table app.sessions (
  token_hash text primary key,
  member_id uuid references app.members(id) on delete cascade,
  admin_id uuid references app.admins(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((member_id is null) <> (admin_id is null))
);
create index sessions_expiry_idx on app.sessions(expires_at);

create table app.admin_setup (
  code_hash text primary key,
  expires_at timestamptz not null
);

create table app.messages (
  id bigint generated always as identity primary key,
  name text not null,
  contact text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table app.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

alter table app.settings enable row level security;
alter table app.members enable row level security;
alter table app.subscriptions enable row level security;
alter table app.admins enable row level security;
alter table app.payments enable row level security;
alter table app.sessions enable row level security;
alter table app.admin_setup enable row level security;
alter table app.messages enable row level security;
alter table app.rate_limits enable row level security;

insert into app.settings(key, value) values
  ('email',   '{"mode":"optional"}'),
  ('plan',    '{"price_inr":59,"upi_id":"7507393931@ybl","payee_name":"Shri.ai"}'),
  ('tools',   '{"agent_builder":"free","video_editor":"free","code_video":"free"}'),
  ('courses', '{"free":"","skill_01":"","skill_02":"","skill_03":"","skill_04":"","skill_05":""}'),
  ('contact', '{"email":"","whatsapp":""}');

-- ---------- private helpers ----------
create or replace function app.err(p_code text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', false, 'error', p_code)
$$;

create or replace function app.hash_token(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p, 'sha256'), 'hex')
$$;

-- returns false when the limit is exceeded (never raises, so the counter is kept)
create or replace function app.rate(p_key text, p_max int, p_secs int) returns boolean
language plpgsql set search_path = '' as $$
declare v_hits int;
begin
  insert into app.rate_limits as r (key, window_start, hits) values (p_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_secs) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_secs) then now() else r.window_start end
  returning hits into v_hits;
  if random() < 0.02 then
    delete from app.rate_limits where window_start < now() - interval '1 day';
    delete from app.sessions where expires_at < now();
  end if;
  return v_hits <= p_max;
end $$;

create or replace function app.new_session(p_member uuid, p_admin uuid, p_ttl interval) returns text
language plpgsql set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into app.sessions(token_hash, member_id, admin_id, expires_at)
  values (app.hash_token(v_token), p_member, p_admin, now() + p_ttl);
  return v_token;
end $$;

create or replace function app.member_id(p_token text) returns uuid
language sql stable set search_path = '' as $$
  select s.member_id from app.sessions s
  where s.token_hash = app.hash_token(coalesce(p_token, '')) and s.member_id is not null and s.expires_at > now()
$$;

create or replace function app.admin_id(p_token text) returns uuid
language sql stable set search_path = '' as $$
  select s.admin_id from app.sessions s
  where s.token_hash = app.hash_token(coalesce(p_token, '')) and s.admin_id is not null and s.expires_at > now()
$$;

create or replace function app.gen_user_code() returns text
language plpgsql set search_path = '' as $$
declare
  v text; b bytea; i int;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  loop
    b := extensions.gen_random_bytes(8);
    v := 'SHRI-';
    for i in 0..7 loop v := v || substr(alphabet, (get_byte(b, i) % 32) + 1, 1); end loop;
    exit when not exists (select 1 from app.members where user_code = v);
  end loop;
  return v;
end $$;

-- marks stale records: unpaid checkouts expire after 48 hours, subscriptions after end date
create or replace function app.expire_stale() returns void
language sql set search_path = '' as $$
  update app.payments set status = 'expired'
   where status = 'pending' and upi_ref is null and created_at < now() - interval '48 hours';
  update app.subscriptions set status = 'expired', updated_at = now()
   where status = 'active' and end_at is not null and end_at <= now();
$$;

create or replace function app.is_premium(p_member uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from app.members m join app.subscriptions s on s.member_id = m.id
    where m.id = p_member and m.status = 'active' and s.status = 'active' and s.end_at > now()
  )
$$;

create or replace function app.check_password(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p is null or char_length(p) < 8 then 'WEAK_PASSWORD'
    when octet_length(p) > 72 then 'PASSWORD_TOO_LONG'
    when p !~ '[A-Za-z]' or p !~ '[0-9]' then 'WEAK_PASSWORD'
    else null end
$$;

create or replace function app.norm_mobile(p text) returns text
language sql immutable set search_path = '' as $$
  select case
    when length(d) = 12 and left(d, 2) = '91' then right(d, 10)
    when length(d) = 11 and left(d, 1) = '0' then right(d, 10)
    else d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') as d) x
$$;

revoke all on all functions in schema app from public, anon, authenticated;

-- ---------- public API (called by the website server) ----------
create or replace function public.shri_public_config() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', true,
    'email_mode', coalesce((select value->>'mode' from app.settings where key = 'email'), 'optional'),
    'plan', (select value from app.settings where key = 'plan'),
    'tools', (select value from app.settings where key = 'tools'),
    'contact', (select value from app.settings where key = 'contact'),
    'free_course_url', coalesce((select value->>'free' from app.settings where key = 'courses'), '')
  )
$$;

create or replace function public.shri_register(p_name text, p_mobile text, p_email text, p_password text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_mobile text := app.norm_mobile(p_mobile);
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_mode text; v_price int; v_pw text;
  v_member uuid; v_sub uuid; v_code text; v_token text;
begin
  if not app.rate('reg:ip:' || coalesce(p_ip, 'none'), 10, 3600) then return app.err('RATE_LIMIT'); end if;
  select coalesce(value->>'mode', 'optional') into v_mode from app.settings where key = 'email';
  select coalesce((value->>'price_inr')::int, 59) into v_price from app.settings where key = 'plan';

  if char_length(v_name) < 2 or char_length(v_name) > 80 then return app.err('INVALID_NAME'); end if;
  if v_mobile !~ '^[6-9][0-9]{9}$' then return app.err('INVALID_MOBILE'); end if;
  if v_email is null and v_mode = 'required' then return app.err('EMAIL_REQUIRED'); end if;
  if v_email is not null and v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return app.err('INVALID_EMAIL'); end if;
  v_pw := app.check_password(p_password);
  if v_pw is not null then return app.err(v_pw); end if;
  if exists (select 1 from app.members where mobile = v_mobile) then return app.err('MOBILE_TAKEN'); end if;
  if v_email is not null and exists (select 1 from app.members where email = v_email) then return app.err('EMAIL_TAKEN'); end if;

  begin
    v_code := app.gen_user_code();
    insert into app.members(user_code, full_name, mobile, email, password_hash)
    values (v_code, v_name, v_mobile, v_email, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
    returning id into v_member;
    insert into app.subscriptions(member_id, amount_inr) values (v_member, v_price) returning id into v_sub;
    insert into app.payments(member_id, subscription_id, amount_inr) values (v_member, v_sub, v_price);
    v_token := app.new_session(v_member, null, interval '30 days');
  exception when unique_violation then
    return app.err('ALREADY_REGISTERED');
  end;
  return jsonb_build_object('ok', true, 'token', v_token, 'user_code', v_code);
end $$;

create or replace function public.shri_login(p_identifier text, p_password text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id text := lower(btrim(coalesce(p_identifier, '')));
  v_m app.members;
begin
  if not app.rate('login:ip:' || coalesce(p_ip, 'none'), 30, 900) then return app.err('RATE_LIMIT'); end if;
  if not app.rate('login:id:' || v_id, 8, 900) then return app.err('RATE_LIMIT'); end if;
  select * into v_m from app.members
   where mobile = app.norm_mobile(v_id) or email = v_id or user_code = upper(v_id)
   limit 1;
  if v_m.id is null then
    perform extensions.crypt('timing-equaliser', extensions.gen_salt('bf', 10));
    return app.err('INVALID_CREDENTIALS');
  end if;
  if extensions.crypt(coalesce(p_password, ''), v_m.password_hash) <> v_m.password_hash then
    return app.err('INVALID_CREDENTIALS');
  end if;
  return jsonb_build_object('ok', true, 'token', app.new_session(v_m.id, null, interval '30 days'));
end $$;

create or replace function public.shri_logout(p_token text) returns jsonb
language sql security definer set search_path = '' as $$
  delete from app.sessions where token_hash = app.hash_token(coalesce(p_token, ''));
  select jsonb_build_object('ok', true);
$$;

create or replace function public.shri_me(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.member_id(p_token); v jsonb;
begin
  if v_id is null then return app.err('UNAUTHORIZED'); end if;
  perform app.expire_stale();
  select jsonb_build_object(
    'ok', true,
    'premium', app.is_premium(m.id),
    'member', jsonb_build_object('user_code', m.user_code, 'full_name', m.full_name, 'mobile', m.mobile,
                                 'email', m.email, 'status', m.status, 'created_at', m.created_at),
    'subscription', jsonb_build_object('plan', s.plan, 'amount_inr', s.amount_inr, 'status', s.status,
                                       'start_at', s.start_at, 'end_at', s.end_at),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'amount_inr', p.amount_inr, 'upi_ref', p.upi_ref,
                                 'status', p.status, 'note', p.note, 'created_at', p.created_at,
                                 'submitted_at', p.submitted_at, 'verified_at', p.verified_at) order by p.created_at desc)
                          from (select * from app.payments where member_id = m.id order by created_at desc limit 12) p), '[]'::jsonb)
  ) into v
  from app.members m join app.subscriptions s on s.member_id = m.id
  where m.id = v_id;
  return v;
end $$;

create or replace function public.shri_submit_payment(p_token text, p_upi_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := app.member_id(p_token);
  v_ref text := regexp_replace(coalesce(p_upi_ref, ''), '[^0-9]', '', 'g');
  v_sub app.subscriptions; v_pay uuid;
begin
  if v_id is null then return app.err('UNAUTHORIZED'); end if;
  if not app.rate('pay:' || v_id::text, 10, 3600) then return app.err('RATE_LIMIT'); end if;
  if v_ref !~ '^[0-9]{12}$' then return app.err('INVALID_UPI_REF'); end if;
  perform app.expire_stale();
  select * into v_sub from app.subscriptions where member_id = v_id;
  if v_sub.status = 'suspended' then return app.err('SUSPENDED'); end if;
  if exists (select 1 from app.payments where upi_ref = v_ref) then return app.err('DUPLICATE_REF'); end if;

  select id into v_pay from app.payments where member_id = v_id and status = 'pending' for update;
  begin
    if v_pay is null then
      insert into app.payments(member_id, subscription_id, amount_inr, upi_ref, submitted_at)
      values (v_id, v_sub.id, v_sub.amount_inr, v_ref, now()) returning id into v_pay;
    else
      update app.payments set upi_ref = v_ref, submitted_at = now() where id = v_pay;
    end if;
  exception when unique_violation then
    return app.err('DUPLICATE_REF');
  end;
  return jsonb_build_object('ok', true, 'payment_id', v_pay);
end $$;

create or replace function public.shri_premium_content(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := app.member_id(p_token);
begin
  if v_id is null then return app.err('UNAUTHORIZED'); end if;
  perform app.expire_stale();
  if not app.is_premium(v_id) then return app.err('NOT_PREMIUM'); end if;
  return jsonb_build_object('ok', true, 'courses', (select value from app.settings where key = 'courses'));
end $$;

create or replace function public.shri_update_account(p_token text, p_name text, p_email text, p_current_password text, p_new_password text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := app.member_id(p_token);
  v_m app.members;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_mode text; v_pw text;
begin
  if v_id is null then return app.err('UNAUTHORIZED'); end if;
  if not app.rate('acct:' || v_id::text, 10, 900) then return app.err('RATE_LIMIT'); end if;
  select * into v_m from app.members where id = v_id;
  if extensions.crypt(coalesce(p_current_password, ''), v_m.password_hash) <> v_m.password_hash then
    return app.err('WRONG_PASSWORD');
  end if;
  select coalesce(value->>'mode', 'optional') into v_mode from app.settings where key = 'email';
  if char_length(v_name) < 2 or char_length(v_name) > 80 then return app.err('INVALID_NAME'); end if;
  if v_email is null and v_mode = 'required' then return app.err('EMAIL_REQUIRED'); end if;
  if v_email is not null and v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then return app.err('INVALID_EMAIL'); end if;
  if v_email is not null and exists (select 1 from app.members where email = v_email and id <> v_id) then return app.err('EMAIL_TAKEN'); end if;
  if nullif(p_new_password, '') is not null then
    v_pw := app.check_password(p_new_password);
    if v_pw is not null then return app.err(v_pw); end if;
    update app.members set password_hash = extensions.crypt(p_new_password, extensions.gen_salt('bf', 10)) where id = v_id;
    delete from app.sessions where member_id = v_id and token_hash <> app.hash_token(p_token);
  end if;
  update app.members set full_name = v_name, email = v_email where id = v_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.shri_contact(p_name text, p_contact text, p_message text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not app.rate('contact:' || coalesce(p_ip, 'none'), 5, 3600) then return app.err('RATE_LIMIT'); end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 then return app.err('INVALID_NAME'); end if;
  if char_length(btrim(coalesce(p_contact, ''))) not between 5 and 120 then return app.err('INVALID_CONTACT'); end if;
  if char_length(btrim(coalesce(p_message, ''))) not between 5 and 2000 then return app.err('INVALID_MESSAGE'); end if;
  insert into app.messages(name, contact, message) values (btrim(p_name), btrim(p_contact), btrim(p_message));
  return jsonb_build_object('ok', true);
end $$;

-- ---------- admin API ----------
create or replace function public.shri_admin_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'has_admin', exists (select 1 from app.admins))
$$;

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

create or replace function public.shri_admin_login(p_username text, p_password text, p_ip text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user text := lower(btrim(coalesce(p_username, ''))); v_a app.admins;
begin
  if not app.rate('alogin:ip:' || coalesce(p_ip, 'none'), 10, 900) then return app.err('RATE_LIMIT'); end if;
  if not app.rate('alogin:u:' || v_user, 6, 900) then return app.err('RATE_LIMIT'); end if;
  select * into v_a from app.admins where username = v_user;
  if v_a.id is null then
    perform extensions.crypt('timing-equaliser', extensions.gen_salt('bf', 12));
    return app.err('INVALID_CREDENTIALS');
  end if;
  if extensions.crypt(coalesce(p_password, ''), v_a.password_hash) <> v_a.password_hash then
    return app.err('INVALID_CREDENTIALS');
  end if;
  return jsonb_build_object('ok', true, 'token', app.new_session(null, v_a.id, interval '12 hours'));
end $$;

create or replace function public.shri_admin_overview(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  perform app.expire_stale();
  return jsonb_build_object('ok', true,
    'members', (select count(*) from app.members),
    'active', (select count(*) from app.subscriptions where status = 'active' and end_at > now()),
    'to_review', (select count(*) from app.payments where status = 'pending' and upi_ref is not null),
    'awaiting_payment', (select count(*) from app.payments where status = 'pending' and upi_ref is null),
    'revenue_inr', (select coalesce(sum(amount_inr), 0) from app.payments where status = 'successful'),
    'unread_messages', (select count(*) from app.messages where not is_read));
end $$;

create or replace function public.shri_admin_members(p_token text, p_search text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  perform app.expire_stale();
  return jsonb_build_object('ok', true, 'members', coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select m.id, m.user_code, m.full_name, m.mobile, m.email, m.status, m.created_at,
             s.status as sub_status, s.start_at, s.end_at,
             (select p.status from app.payments p where p.member_id = m.id order by p.created_at desc limit 1) as last_payment
      from app.members m join app.subscriptions s on s.member_id = m.id
      where v_q is null
         or m.full_name ilike '%' || v_q || '%'
         or (regexp_replace(v_q, '[^0-9]', '', 'g') <> '' and m.mobile like '%' || regexp_replace(v_q, '[^0-9]', '', 'g') || '%')
         or m.user_code ilike '%' || v_q || '%'
         or m.email ilike '%' || v_q || '%'
      order by m.created_at desc limit 200) x), '[]'::jsonb));
end $$;

create or replace function public.shri_admin_payments(p_token text, p_status text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  perform app.expire_stale();
  return jsonb_build_object('ok', true, 'payments', coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc) from (
      select p.id, p.amount_inr, p.upi_ref, p.status, p.note, p.created_at, p.submitted_at, p.verified_at,
             m.user_code, m.full_name, m.mobile
      from app.payments p join app.members m on m.id = p.member_id
      where coalesce(p_status, '') = ''
         or (p_status = 'review' and p.status = 'pending' and p.upi_ref is not null)
         or (p_status <> 'review' and p.status = p_status)
      order by p.created_at desc limit 300) x), '[]'::jsonb));
end $$;

create or replace function public.shri_admin_review_payment(p_token text, p_payment_id uuid, p_approve boolean, p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := app.admin_id(p_token); v_p app.payments;
begin
  if v_admin is null then return app.err('UNAUTHORIZED'); end if;
  select * into v_p from app.payments where id = p_payment_id for update;
  if v_p.id is null then return app.err('NOT_FOUND'); end if;
  if v_p.status <> 'pending' or v_p.upi_ref is null then return app.err('NOT_REVIEWABLE'); end if;
  if p_approve then
    update app.payments set status = 'successful', verified_at = now(), verified_by = v_admin,
           note = nullif(btrim(coalesce(p_note, '')), '') where id = v_p.id;
    update app.subscriptions set
      status = 'active',
      start_at = case when status = 'active' and end_at > now() then start_at else now() end,
      end_at = greatest(now(), coalesce(end_at, now())) + interval '30 days',
      updated_at = now()
    where id = v_p.subscription_id;
    update app.members set status = 'active' where id = v_p.member_id and status = 'pending';
  else
    update app.payments set status = 'failed', verified_at = now(), verified_by = v_admin,
           note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Payment could not be verified') where id = v_p.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.shri_admin_set_subscription(p_token text, p_member_id uuid, p_action text, p_days int default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_days int := least(greatest(coalesce(p_days, 30), 1), 366);
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  if not exists (select 1 from app.members where id = p_member_id) then return app.err('NOT_FOUND'); end if;
  if p_action = 'activate' then
    update app.subscriptions set status = 'active',
      start_at = case when status = 'active' and end_at > now() then start_at else now() end,
      end_at = greatest(now(), coalesce(end_at, now())) + make_interval(days => v_days), updated_at = now()
    where member_id = p_member_id;
    update app.members set status = 'active' where id = p_member_id;
  elsif p_action = 'suspend' then
    update app.subscriptions set status = 'suspended', updated_at = now() where member_id = p_member_id;
    update app.members set status = 'suspended' where id = p_member_id;
    delete from app.sessions where member_id = p_member_id;
  elsif p_action = 'unsuspend' then
    update app.subscriptions set status = case when end_at > now() then 'active' when end_at is null then 'pending' else 'expired' end,
      updated_at = now() where member_id = p_member_id;
    update app.members m set status = case when s.end_at is null then 'pending' else 'active' end
      from app.subscriptions s where s.member_id = m.id and m.id = p_member_id;
  else
    return app.err('INVALID_ACTION');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.shri_admin_settings(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  return jsonb_build_object('ok', true, 'settings', (select jsonb_object_agg(key, value) from app.settings));
end $$;

create or replace function public.shri_admin_update_setting(p_token text, p_key text, p_value jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb; k text;
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  select value into v_old from app.settings where key = p_key;
  if v_old is null or jsonb_typeof(p_value) <> 'object' then return app.err('INVALID_SETTING'); end if;
  -- keep only keys that already exist, store values as text
  v_new := v_old;
  for k in select jsonb_object_keys(p_value) loop
    if v_old ? k then
      if p_key = 'plan' and k = 'price_inr' then
        continue; -- price is fixed at ₹59 by the business rule
      end if;
      v_new := jsonb_set(v_new, array[k], to_jsonb(left(coalesce(p_value->>k, ''), 500)));
    end if;
  end loop;
  if p_key = 'email' and v_new->>'mode' not in ('optional', 'required') then return app.err('INVALID_SETTING'); end if;
  if p_key = 'tools' and exists (select 1 from jsonb_each_text(v_new) where value not in ('free', 'paid', 'off')) then
    return app.err('INVALID_SETTING');
  end if;
  if p_key = 'plan' and coalesce(v_new->>'upi_id', '') !~ '^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$' then return app.err('INVALID_SETTING'); end if;
  if p_key = 'courses' and exists (select 1 from jsonb_each_text(v_new) where value <> '' and value !~ '^https://') then
    return app.err('INVALID_URL');
  end if;
  update app.settings set value = v_new, updated_at = now() where key = p_key;
  return jsonb_build_object('ok', true, 'value', v_new);
end $$;

create or replace function public.shri_admin_messages(p_token text, p_mark_read boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if app.admin_id(p_token) is null then return app.err('UNAUTHORIZED'); end if;
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc), '[]'::jsonb) into v
    from (select * from app.messages order by created_at desc limit 200) x;
  if p_mark_read then update app.messages set is_read = true where not is_read; end if;
  return jsonb_build_object('ok', true, 'messages', v);
end $$;

-- only the website's public key role may call the shri_* functions
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'shri\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated, service_role', f.sig);
  end loop;
end $$;
