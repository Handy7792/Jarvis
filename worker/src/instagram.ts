// Instagram Graph API (Instagram Login). Needs IG_USER_ID and IG_ACCESS_TOKEN.
// The Analyst falls back to "numbers missing" when these are not set.
const BASE = process.env.IG_GRAPH_BASE || "https://graph.instagram.com/v23.0";

export const instagramReady = () => Boolean(process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN);

async function get(path: string, params: Record<string, string>) {
  const u = new URL(`${BASE}/${path}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set("access_token", process.env.IG_ACCESS_TOKEN!);
  const r = await fetch(u);
  const j: any = await r.json();
  if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram ${r.status}`);
  return j;
}

/** Account totals for a window (views, reach, interactions, followers). */
export async function accountInsights(sinceDays: number) {
  const until = Math.floor(Date.now() / 1000), since = until - sinceDays * 86400;
  const totals = await get(`${process.env.IG_USER_ID}/insights`, {
    metric: "views,reach,total_interactions,comments,profile_links_taps",
    period: "day", metric_type: "total_value", since: String(since), until: String(until),
  });
  const profile = await get(process.env.IG_USER_ID!, { fields: "followers_count,media_count,username" });
  const out: Record<string, number | string> = { followers: profile.followers_count, username: profile.username };
  for (const m of totals.data ?? []) out[m.name] = m.total_value?.value ?? null;
  return out;
}

/** Recent posts with their own numbers. */
export async function recentMedia(days: number) {
  const media = await get(`${process.env.IG_USER_ID}/media`, { fields: "id,caption,media_type,media_product_type,permalink,timestamp", limit: "30" });
  const cutoff = Date.now() - days * 864e5;
  const rows = [];
  for (const m of media.data ?? []) {
    if (Date.parse(m.timestamp) < cutoff) continue;
    let stats: Record<string, number> = {};
    try {
      const ins = await get(`${m.id}/insights`, { metric: "views,reach,likes,comments,saved,shares" });
      for (const x of ins.data ?? []) stats[x.name] = x.values?.[0]?.value ?? x.total_value?.value;
    } catch { /* some media types have fewer metrics */ }
    rows.push({ when: m.timestamp, type: m.media_product_type || m.media_type, link: m.permalink, caption: String(m.caption || "").slice(0, 140), ...stats });
  }
  return rows;
}
