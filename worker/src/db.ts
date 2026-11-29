import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");

// Service role: the worker writes past row level security. Never ship this key to a browser.
export const db = createClient(url, key, { auth: { persistSession: false } });

export type Result = "Running" | "Pass" | "Fail" | "Skipped";

export async function heartbeat(e: {
  agentId: string; agent: string; result: Result; what: string;
  credits?: string; problems?: string; runId: string; requestId?: string | null;
}) {
  const { error } = await db.from("events").insert({
    agent: e.agent, agent_id: e.agentId, result: e.result, what: e.what,
    credits: e.credits ?? null, problems: e.problems ?? null, run_id: e.runId, request_id: e.requestId ?? null,
  });
  if (error) console.error("heartbeat failed", error.message);
}

export async function addReport(r: {
  agentId: string; agent: string; headline: string; numbers?: string; best?: string;
  worst?: string; recommendation?: string; detail?: string;
}) {
  const { error } = await db.from("reports").insert({
    agent: r.agent, agent_id: r.agentId, headline: r.headline, numbers: r.numbers ?? null, best: r.best ?? null,
    worst: r.worst ?? null, recommendation: r.recommendation ?? null, detail: r.detail ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function mergeState(key: string, value: Record<string, unknown>) {
  const { data } = await db.from("state").select("value").eq("key", key).maybeSingle();
  const merged = { ...((data?.value as Record<string, unknown>) ?? {}), ...value };
  const { error } = await db.from("state").upsert({ key, value: merged, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function recentReports(agentId?: string, limit = 7) {
  let q = db.from("reports").select("date,agent,headline,numbers,best,worst,recommendation").order("date", { ascending: false }).limit(limit);
  if (agentId) q = q.eq("agent_id", agentId);
  const { data } = await q;
  return data ?? [];
}
