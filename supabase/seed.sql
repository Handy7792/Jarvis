-- History copied from the Claude Jarvis artifact on 29 Nov 2026. Safe to run once.
insert into public.events (agent, agent_id, result, ts, what, credits, problems) values
('Trend Scout','scout','Pass','2026-11-29T14:20:00Z','Seed run: 12 trends and 14 hashtags logged from Instagram and TikTok outliers','vidIQ 10',null),
('Setup',null,'Pass','2026-11-29T16:00:00Z','Agents moved to the cloud, Producer on the laptop, Drive connected',null,null),
('Producer','producer','Running','2026-11-29T16:24:00Z','started',null,null),
('Producer','producer','Skipped','2026-11-29T16:25:00Z','nothing to do: no Pipeline rows with status Script ready','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen',null),
('Publisher','publisher','Running','2026-11-29T17:42:00Z','started',null,null),
('Publisher','publisher','Skipped','2026-11-29T17:44:00Z','Approval pack for 30 Nov to 6 Dec: 0 posts, no Produced rows for that week; nothing scheduled','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen','No Script ready or Produced rows for W49; run the Script Writer, then the Producer. Push notification tool not available'),
('Producer','producer','Running','2026-11-29T18:31:00Z','started',null,null),
('Producer','producer','Skipped','2026-11-29T18:32:00Z','nothing to do: no Pipeline rows with status Script ready','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen',null),
('Script Writer','writer','Running','2026-11-29T18:41:40Z','started',null,null),
('Script Writer','writer','Pass','2026-11-29T18:53:40Z','W49 (30 Nov to 6 Dec) written: 14 reels and 3 carousels in the script library, 17 Pipeline rows Script ready','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen','No Analyst recommendations yet. Only SAP news verified under 7 days (reported, not confirmed). HACK flow must cover each named freebie. W49R01 posts 30 Nov 08:00 and needs producing and approving first.'),
('Script Writer','writer','Running','2026-11-29T18:54:00Z','started (manual run for W49)',null,null),
('Script Writer','writer','Skipped','2026-11-29T18:54:44Z','W49 already written at 18:53 (17 rows Script ready); nothing rewritten','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen','Say which W49 pieces to rewrite, if any'),
('Analyst','analyst','Running','2026-11-29T19:07:00Z','started (manual rerun after folder access fix)',null,null),
('Analyst','analyst','Pass','2026-11-29T19:14:00Z','Week 23 to 29 Nov: Reports and Scorecard rows added from Instagram owner insights; Pipeline links already complete','0 vidIQ, 0 ElevenLabs characters, 0 HeyGen','Earlier 15:07 run stopped because the RatioMesh_Social folder was not connected; fixed and rerun manually. TikTok views, DM clicks and trial starts not available, left blank.');
insert into public.reports (agent, agent_id, date, headline, numbers, best, worst, recommendation, detail) values
('Analyst','analyst','2026-11-29T19:14:00Z','6 HACK posts got 1,542 Instagram views in 7 days, 34% of the 4,500 target. Only 2 post comments, a 0.13% keyword rate against 3%.','Yesterday: 518 views, 139 reached, 2 comments. 7 days: 2,037 account views, 719 reached, 116 interactions, 4 comments, 0 profile link taps, 649 followers. TikTok views, DM clicks, trial starts blank.','26 Nov 07:15 reel https://www.instagram.com/reel/DgMi4uBIMfq/ : 446 views, 40 likes, 3 saves','A3 Barclays carousel https://www.instagram.com/p/DgUXCryFiZu/ : 39 views, 13 reached after 11 hours','Put the HACK line first in the caption and say it on camera in the first 10 seconds. The 27 Nov reel did this and got the week''s only 2 post comments.','Weakest stage: keyword comments. Views at 34% of target. Only 6 posts, so treat this as a W49 test.'),
('Trend Scout','scout','2026-11-29T14:20:00Z','Claude job search tutorials are the biggest breakouts in your niche','Top outliers 59.6x and 255x their creators'' usual views','@bigpictureclub 6 week job search sprint, 961.9K views',null,'Make a December sprint reel, a Claude prompt to find the hiring manager, and a job title hook (only if true for you)','Full list in the Trends tab of the Content Ops sheet');
insert into public.state (key, value) values
('pipeline', '{"Live": 2, "Script ready": 17}'),
('signups', '{"month": "2026-11", "count": 0, "goal": 100}')
on conflict (key) do update set value = excluded.value, updated_at = now();
