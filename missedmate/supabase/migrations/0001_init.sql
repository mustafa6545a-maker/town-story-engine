-- MissedMate schema. Every tenant table carries business_id and is protected by RLS.
-- Writes that have side effects (SMS, billing, calls) happen only on the server with
-- the service role; signed-in users get the narrowest grants that the dashboard needs.

create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  owner_name text not null,
  email text not null,
  phone text not null,
  category text not null,
  postcode text not null,
  twilio_number text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null check (role in ('owner','admin','member')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index on public.business_members (user_id);

create table public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  email text not null,
  role text not null check (role in ('admin','member')),
  token text not null unique,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, email)
);

create table public.business_settings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses on delete cascade,
  auto_reply_enabled boolean not null default true,
  call_mode text not null default 'ring_first' check (call_mode in ('ring_first','forwarded')),
  ring_seconds int not null default 20 check (ring_seconds between 5 and 45),
  call_screening boolean not null default true,
  opening_hours jsonb not null,
  send_outside_hours boolean not null default true,
  cooldown_minutes int not null default 240 check (cooldown_minutes between 15 and 10080),
  missed_call_message text not null,
  out_of_hours_message text not null,
  emergency_available boolean not null default false,
  emergency_instructions text not null default '',
  response_style text not null default 'friendly' check (response_style in ('friendly','professional','concise')),
  ai_enabled boolean not null default true,
  ai_instructions text not null default '',
  service_area text not null default '',
  owner_alerts_sms boolean not null default false,
  no_reply_follow_up boolean not null default true,
  no_reply_hours int not null default 24 check (no_reply_hours between 1 and 168),
  owner_reminder boolean not null default true,
  owner_reminder_hours int not null default 4 check (owner_reminder_hours between 1 and 168),
  quote_follow_up boolean not null default false,
  quote_follow_up_days int not null default 3 check (quote_follow_up_days between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses on delete cascade,
  plan text not null default 'professional' check (plan in ('starter','professional','business')),
  status text not null default 'trialing',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One row per phone number a business has dealt with: opt-out and auto-reply cooldown.
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  phone text not null,
  opted_out_at timestamptz,
  last_auto_reply_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, phone)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  customer_name text,
  phone text not null,
  email text,
  postcode text,
  service text,
  job_description text,
  source text not null check (source in ('missed_call','sms','manual','web')),
  urgency text not null default 'unknown' check (urgency in ('unknown','low','normal','high','emergency')),
  status text not null default 'new' check (status in ('new','contacted','qualified','quoted','booked','completed','lost')),
  estimated_value_pence bigint check (estimated_value_pence >= 0),
  ai_summary text,
  quoted_at timestamptz,
  last_contact_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, id)
);
create index on public.leads (business_id, created_at desc);
create index on public.leads (business_id, status);
create index on public.leads (business_id, phone);

create table public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  lead_id uuid not null,
  author_id uuid references public.profiles on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.lead_notes (lead_id, created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  lead_id uuid not null,
  phone text not null,
  mode text not null default 'ai' check (mode in ('ai','human')),
  needs_attention boolean not null default false,
  ai_turns int not null default 0,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (business_id, phone),
  unique (business_id, id),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.conversations (business_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  conversation_id uuid not null,
  direction text not null check (direction in ('inbound','outbound')),
  author text not null check (author in ('customer','ai','owner','system')),
  kind text not null default 'reply' check (kind in ('missed_call','reply','follow_up','booking','opt_out')),
  body text not null,
  status text not null check (status in ('received','queued','sent','delivered','failed')),
  twilio_sid text unique,
  dedupe_key text,
  error text,
  attempts int not null default 0,
  next_retry_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, dedupe_key),
  foreign key (business_id, conversation_id) references public.conversations (business_id, id) on delete cascade
);
create index on public.messages (conversation_id, created_at);
create index on public.messages (business_id, created_at);
create index on public.messages (next_retry_at) where next_retry_at is not null;

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  twilio_call_sid text not null unique,
  from_number text,
  status text not null default 'ringing' check (status in ('ringing','answered','missed')),
  dial_status text,
  accepted boolean not null default false,
  lead_id uuid,
  auto_reply text,
  duration_seconds int,
  created_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete set null (lead_id)
);
create index on public.calls (business_id, created_at desc);

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  lead_id uuid not null,
  type text not null check (type in ('no_reply','owner_reminder','quote')),
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','sent','cancelled','skipped','failed','done')),
  note text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (lead_id, type),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.follow_ups (due_at) where status = 'pending';
create index on public.follow_ups (business_id, status);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  lead_id uuid not null,
  requested_at timestamptz not null,
  suggested_at timestamptz,
  status text not null default 'requested'
    check (status in ('requested','accepted','declined','time_suggested','customer_agreed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.bookings (business_id, status);

create table public.lead_photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  lead_id uuid not null,
  storage_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp')),
  size_bytes int not null check (size_bytes between 1 and 8388608),
  created_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.lead_photos (lead_id);

-- Unguessable link a customer uses to add photos or request a time. Only a hash is kept.
create table public.customer_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  lead_id uuid not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  lead_id uuid,
  type text not null,
  summary text not null,
  created_at timestamptz not null default now(),
  foreign key (business_id, lead_id) references public.leads (business_id, id) on delete cascade
);
create index on public.activity_logs (business_id, created_at desc);

-- Numbers the operator has bought in Twilio and not yet handed to a business.
create table public.phone_numbers (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  business_id uuid unique references public.businesses on delete set null,
  created_at timestamptz not null default now()
);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

---------------------------------------------------------------- functions

create or replace function public.has_role(bid uuid, roles text[] default array['owner','admin','member'])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = bid and m.user_id = auth.uid() and m.role = any(roles)
  );
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger touch before update on public.businesses for each row execute function public.touch_updated_at();
create trigger touch before update on public.business_settings for each row execute function public.touch_updated_at();
create trigger touch before update on public.subscriptions for each row execute function public.touch_updated_at();
create trigger touch before update on public.leads for each row execute function public.touch_updated_at();
create trigger touch before update on public.bookings for each row execute function public.touch_updated_at();

-- Claim the right to auto-text a number. Returns false when opted out or inside the cooldown.
create or replace function public.claim_auto_reply(bid uuid, p_phone text, cooldown_minutes int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare claimed int;
begin
  insert into public.contacts (business_id, phone) values (bid, p_phone)
  on conflict (business_id, phone) do nothing;
  update public.contacts set last_auto_reply_at = now()
  where business_id = bid and phone = p_phone and opted_out_at is null
    and (last_auto_reply_at is null or last_auto_reply_at < now() - make_interval(mins => cooldown_minutes));
  get diagnostics claimed = row_count;
  return claimed = 1;
end $$;

-- Hand a free pool number to a business, atomically.
create or replace function public.claim_phone_number(bid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare picked text;
begin
  select twilio_number into picked from public.businesses where id = bid for update;
  if picked is not null then return picked; end if;
  update public.phone_numbers set business_id = bid
  where id = (select id from public.phone_numbers where business_id is null
              order by created_at limit 1 for update skip locked)
  returning number into picked;
  if picked is not null then
    update public.businesses set twilio_number = picked where id = bid;
  end if;
  return picked;
end $$;

create or replace function public.hit_rate_limit(p_key text, window_seconds int, max_hits int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / window_seconds) * window_seconds);
  c int;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning count into c;
  return c <= max_hits;
end $$;

-- Onboarding: creates the business, owner membership, settings and 14-day trial in one go.
create or replace function public.create_business(business jsonb, settings jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); bid uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  if exists (select 1 from public.business_members where user_id = uid and role = 'owner') then
    raise exception 'business already exists';
  end if;
  insert into public.businesses (name, owner_name, email, phone, category, postcode)
  values (business->>'name', business->>'owner_name', business->>'email', business->>'phone',
          business->>'category', business->>'postcode')
  returning id into bid;
  insert into public.business_members (business_id, user_id, role) values (bid, uid, 'owner');
  insert into public.business_settings (business_id, opening_hours, missed_call_message, out_of_hours_message,
      emergency_available, emergency_instructions, response_style)
  values (bid, settings->'opening_hours', settings->>'missed_call_message', settings->>'out_of_hours_message',
      coalesce((settings->>'emergency_available')::boolean, false),
      coalesce(settings->>'emergency_instructions', ''), coalesce(settings->>'response_style', 'friendly'));
  insert into public.subscriptions (business_id, plan, status, trial_ends_at)
  values (bid, 'professional', 'trialing', now() + interval '14 days');
  return bid;
end $$;

---------------------------------------------------------------- privileges and RLS

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_role(uuid, text[]) to authenticated;
grant execute on function public.create_business(jsonb, jsonb) to authenticated;
grant execute on function public.claim_auto_reply(uuid, text, int) to service_role;
grant execute on function public.claim_phone_number(uuid) to service_role;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
grant all on all tables in schema public to service_role;

do $$
declare t text;
begin
  foreach t in array array['profiles','businesses','business_members','business_invites','business_settings',
    'subscriptions','contacts','leads','lead_notes','conversations','messages','calls','follow_ups','bookings',
    'lead_photos','customer_links','activity_logs','phone_numbers','webhook_events','rate_limits']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Read-only for every member of the owning business. The server does the writing.
  foreach t in array array['business_settings','subscriptions','contacts','leads','lead_notes','conversations',
    'messages','calls','follow_ups','bookings','lead_photos','activity_logs']
  loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using (public.has_role(business_id))', t);
  end loop;
end $$;

grant select, update (full_name) on public.profiles to authenticated;
create policy own_profile_read on public.profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from public.business_members them
    where them.user_id = profiles.id and public.has_role(them.business_id)));
create policy own_profile_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

grant select on public.businesses to authenticated;
grant update (name, owner_name, email, phone, category, postcode) on public.businesses to authenticated;
create policy member_read on public.businesses for select to authenticated using (public.has_role(id));
create policy manager_update on public.businesses for update to authenticated
  using (public.has_role(id, array['owner','admin'])) with check (public.has_role(id, array['owner','admin']));

grant select on public.business_members to authenticated;
create policy member_read on public.business_members for select to authenticated using (public.has_role(business_id));

grant select on public.business_invites to authenticated;
create policy manager_read on public.business_invites for select to authenticated
  using (public.has_role(business_id, array['owner','admin']));

-- Direct edits a signed-in member may make from the dashboard.
grant update on public.business_settings to authenticated;
create policy manager_update on public.business_settings for update to authenticated
  using (public.has_role(business_id, array['owner','admin'])) with check (public.has_role(business_id, array['owner','admin']));

grant insert, update on public.leads to authenticated;
create policy member_insert on public.leads for insert to authenticated with check (public.has_role(business_id));
create policy member_update on public.leads for update to authenticated
  using (public.has_role(business_id)) with check (public.has_role(business_id));
grant delete on public.leads to authenticated;
create policy manager_delete on public.leads for delete to authenticated
  using (public.has_role(business_id, array['owner','admin']));

grant insert on public.lead_notes to authenticated;
create policy member_insert on public.lead_notes for insert to authenticated
  with check (public.has_role(business_id) and author_id = auth.uid());

---------------------------------------------------------------- private photo storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lead-photos', 'lead-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
-- No storage policies: only the server (service role) reads or writes, after its own checks.
