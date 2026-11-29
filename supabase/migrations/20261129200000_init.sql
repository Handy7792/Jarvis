-- Jarvis: the shared brain every agent reports into.
-- Run once in Supabase (SQL editor, or `supabase db push`).

create extension if not exists pgcrypto;

-- Who may sign in to Jarvis. Add your own email after running this file:
--   insert into public.app_owner (email) values ('you@example.com');
create table if not exists public.app_owner (
  email text primary key
);

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_owner where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- The agents Jarvis knows about. "runs_on" says who runs it today:
-- 'worker' (the new cloud worker) or 'claude' (a Claude scheduled task, until it is moved).
create table if not exists public.agents (
  id text primary key,
  name text not null,
  runs_on text not null default 'claude' check (runs_on in ('worker','claude','vidiq')),
  schedule text,               -- cron in Europe/London, e.g. '37 6 * * 4'
  max_minutes int not null default 60,
  enabled boolean not null default true,
  description text,
  next_run_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Every heartbeat: one row when a run starts (Running) and one when it ends.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  agent text not null,          -- agent name as people read it, e.g. 'Trend Scout'
  agent_id text references public.agents(id),
  result text not null check (result in ('Running','Pass','Fail','Skipped','Request')),
  what text,
  credits text,
  problems text,
  run_id uuid,
  request_id uuid
);
create index if not exists events_ts on public.events (ts desc);
create index if not exists events_agent on public.events (agent_id, ts desc);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  date timestamptz not null default now(),
  agent text not null,
  agent_id text references public.agents(id),
  headline text,
  numbers text,
  best text,
  worst text,
  recommendation text,
  detail text
);
create index if not exists reports_date on public.reports (date desc);

-- Small shared values: pipeline counts, sign ups, anything an agent wants Jarvis to show.
create table if not exists public.state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Requests Henry sends from Jarvis. The worker picks up its own agents' requests;
-- Claude agents read theirs at the start of each run until they are moved.
create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  agent_id text not null references public.agents(id),
  message text not null,
  status text not null default 'queued' check (status in ('queued','running','done','failed','cancelled')),
  source text not null default 'jarvis',
  picked_at timestamptz,
  finished_at timestamptz,
  result text
);
create index if not exists requests_open on public.requests (status, created_at);

-- Trend Scout output.
create table if not exists public.trends (
  id uuid primary key default gen_random_uuid(),
  found_at timestamptz not null default now(),
  kind text not null default 'post' check (kind in ('post','news','format')),
  platform text,
  title text not null,
  link text,
  creator text,
  views bigint,
  why_it_works text,
  our_angle text,
  unique (link)
);

create table if not exists public.hashtags (
  tag text primary key,
  status text not null default 'Rotate' check (status in ('Core','Rotate','Test','Retired')),
  last_seen timestamptz,
  note text
);

-- Row level security: only the owner reads and writes from the browser.
-- The worker uses the service role key, which bypasses these policies.
do $$
declare t text;
begin
  foreach t in array array['agents','events','reports','state','requests','trends','hashtags'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;
alter table public.app_owner enable row level security;
drop policy if exists owner_read on public.app_owner;
create policy owner_read on public.app_owner for select using (public.is_owner());

-- Live updates for the Jarvis screen.
do $$
begin
  begin execute 'alter publication supabase_realtime add table public.events'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.requests'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.state'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.reports'; exception when others then null; end;
  begin execute 'alter publication supabase_realtime add table public.agents'; exception when others then null; end;
end $$;

-- The agents, with where each one runs on day one of the move.
insert into public.agents (id, name, runs_on, schedule, max_minutes, description) values
 ('scout','Trend Scout','worker','37 6 * * 4',30,'Finds breakout posts and fresh news in your niche every Thursday.'),
 ('writer','Script Writer','claude','13 9 * * 4',60,'Writes next week''s 14 reels and 3 carousels from the trends and the Analyst''s advice.'),
 ('producer','Producer','claude','23 8-22/2 * * *',90,'Makes one reel or carousel per run. HeyGen first, your ElevenLabs voice when HeyGen credits run out.'),
 ('publisher','Publisher','claude','41 17 * * 0',240,'Sends you the week''s approval pack and schedules only what you approve.'),
 ('analyst','Analyst','worker','47 7 * * *',30,'Reads yesterday''s numbers every morning and says what to change.'),
 ('levelup','Level Up','claude',null,180,'Level Up course episode production.'),
 ('posts','Posts','vidiq',null,0,'Your Instagram and TikTok posts.')
on conflict (id) do update set name = excluded.name, runs_on = excluded.runs_on, schedule = excluded.schedule,
  max_minutes = excluded.max_minutes, description = excluded.description, updated_at = now();
update public.agents set enabled = false where id = 'levelup';

-- Only signed in people may call the owner check (the API uses it to confirm Henry).
revoke execute on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;
