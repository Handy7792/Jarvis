# Jarvis

Henry's agent command centre, moved out of Claude.

```
jarvis-ops/
  supabase/   the shared brain: every agent reports here (database, login, live updates)
  web/        the Jarvis screen: living orb, always-on voice, requests to agents (Next.js on Vercel)
  worker/     the cloud worker that runs agents on schedule and on request (Node on Railway)
```

How it fits together:

```
 you ── voice ──► ElevenLabs "Jarvis" agent ──┐  (tools run in your browser)
 you ── screen ─► web (Vercel) ───────────────┼──► Supabase ◄── worker (Railway): Trend Scout, Analyst
                                              │                   ▲
                                              └──────────────────┘◄── Claude scheduled tasks: Script Writer,
                                                                        Producer, Publisher (via Supabase connector)
```

## Where each agent runs after tonight

| Agent | Runs on | Next step |
| --- | --- | --- |
| Trend Scout | worker | Moved. Switch off its Claude scheduled task once the worker is live. |
| Analyst | worker | Moved. Needs Instagram keys (step 6) for numbers. Switch off its Claude task after. |
| Script Writer | Claude | Moves when the Content Ops sheet moves into Supabase. |
| Producer | Claude, laptop | Moves when HeyGen runs by API instead of in Chrome. |
| Publisher | Claude | Moves when Meta and TikTok developer apps are approved. |
| Level Up | Claude, paused | Later. |

Claude agents keep reporting to Jarvis through the Supabase connector (step 7).

## Setup, in order

Allow about 45 minutes. Keep every key out of git: they go into the hosts' settings only.

### 1. Pull the code

```bash
git clone https://github.com/Handy7792/jarvis-ops.git
cd jarvis-ops
```

### 2. Supabase (the database)

1. Go to https://supabase.com, sign in with GitHub, and create a project named `jarvis`, region London (eu-west-2). Save the database password somewhere safe.
2. Open **SQL Editor**, paste all of `supabase/migrations/20261129200000_init.sql`, and run it.
3. Paste all of `supabase/seed.sql` and run it. This brings across your history from the Claude Jarvis.
4. Run this once, with the email you will sign in with:
   ```sql
   insert into public.app_owner (email) values ('YOUR_EMAIL');
   ```
5. **Authentication, URL Configuration**: set Site URL to your Vercel address once you have it (step 4).
6. **Project Settings, API**: copy the Project URL, the `anon` key and the `service_role` key.

### 3. Anthropic API key

Go to https://console.anthropic.com, **API keys**, create a key named `jarvis`, and add a few pounds of credit. The worker and the typed ask box use it.

### 4. Vercel (the screen)

1. Go to https://vercel.com, sign in with GitHub, **Add New Project**, import `Handy7792/jarvis-ops`.
2. Set **Root Directory** to `web`.
3. Add these environment variables:

   | Name | Value |
   | --- | --- |
   | NEXT_PUBLIC_SUPABASE_URL | Supabase Project URL |
   | NEXT_PUBLIC_SUPABASE_ANON_KEY | Supabase anon key |
   | ANTHROPIC_API_KEY | from step 3 |
   | ANTHROPIC_MODEL | claude-sonnet-5-5 |
   | ELEVENLABS_API_KEY | ElevenLabs, Profile, API keys |
   | ELEVENLABS_AGENT_ID | agent_1701m8mf1xfce1qr8wbnrsp5wvpj |

4. Deploy. Put the address it gives you into Supabase Site URL (step 2.5).
5. Open it, enter your email, click the link in your inbox. Jarvis loads with your history.

### 5. Railway (the worker)

1. Go to https://railway.com, sign in with GitHub, **New Project, Deploy from GitHub repo**, pick `jarvis-ops`.
2. In the service settings set **Root Directory** to `worker`. Railway finds the Dockerfile.
3. Add variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL=claude-sonnet-5-5`.
4. Deploy. The log should say `scheduled: 2 agents` and `Jarvis worker up`.
5. Test from Jarvis: **Ask an agent**, pick Trend Scout, send "Do a quick scan now". Its moon should light up within 15 seconds.

Run an agent once from your own machine instead:
```bash
cd worker && cp .env.example .env   # fill it in
npm install && node --env-file=.env node_modules/.bin/tsx src/index.ts --once scout
```

### 6. Instagram numbers for the Analyst

The Analyst used vidIQ inside Claude. Outside Claude it reads Instagram directly:

1. https://developers.facebook.com, **Create App**, type Business, add the **Instagram** product, choose **API setup with Instagram login**.
2. Add @dr_henryanderson as an Instagram tester, accept the invite in the Instagram app, then **Generate token** with `instagram_business_basic` and `instagram_business_manage_insights`.
3. In Railway add `IG_USER_ID` (shown next to the token) and `IG_ACCESS_TOKEN`. The token lasts 60 days; refresh it before then.

Until this is done the Analyst still runs and says the numbers are missing.

### 7. Keep the Claude agents reporting into Jarvis

1. In claude.ai, **Settings, Connectors**, finish connecting **Supabase**.
2. Tell Claude: "update the run book heartbeat to write to Supabase". Claude changes the "Heartbeat for Jarvis" section so the Script Writer, Producer and Publisher insert their events into `public.events` and read any queued `public.requests` for themselves at the start of each run.

### 8. Voice

The ElevenLabs agent **Jarvis** (`agent_1701m8mf1xfce1qr8wbnrsp5wvpj`) is already set up with its prompt and six tools. In ElevenLabs, **Agents, Jarvis, Security**, turn on **Enable authentication** so only your signed in Jarvis can start a conversation. Change the voice there whenever you like.

In Jarvis, tap the orb or press Space once and just talk. It keeps listening until you tap again.

### 9. Switch off the moved Claude tasks

When the worker has run once, switch off **RatioMesh AI: Trend Scout (weekly, cloud)** and **RatioMesh AI: Analyst (daily, cloud)** in Claude's scheduled tasks, so they do not run twice.

## Change a schedule

Schedules live in the `agents` table (cron in London time). Edit the row in Supabase; the worker picks it up within 10 minutes.

## Costs, roughly

Supabase free tier, Vercel free tier, Railway about $5 a month, Anthropic usage per run (a Trend Scout run is roughly 100k tokens), ElevenLabs minutes from your plan.
