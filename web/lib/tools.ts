import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The facts Jarvis can look up. Used by the typed ask (server, Claude) and the
 * voice agent (browser, ElevenLabs client tools), so both give the same answers.
 */
export function jarvisTools(db: SupabaseClient) {
  const like = (s?: string) => (s ? String(s).toLowerCase().split(" ")[0] : "");
  return {
    async get_agents() {
      const { data: agents } = await db.from("agents").select("id,name,runs_on,schedule,enabled,next_run_at,description");
      const { data: ev } = await db.from("events").select("agent_id,ts,result,what,problems").order("ts", { ascending: false }).limit(200);
      return (agents ?? []).filter((a) => a.id !== "posts").map((a) => {
        const last = (ev ?? []).find((e) => e.agent_id === a.id);
        return { agent: a.name, id: a.id, runs_on: a.runs_on === "worker" ? "Jarvis cloud worker" : "Claude scheduled task", enabled: a.enabled,
          next_run: a.next_run_at, last_result: last?.result ?? null, last_at: last?.ts ?? null, last_what: last?.what ?? null, problems: last?.problems ?? null };
      });
    },
    async get_events({ agent, limit }: { agent?: string; limit?: number } = {}) {
      const { data } = await db.from("events").select("ts,agent,result,what,credits,problems").order("ts", { ascending: false }).limit(Math.min(60, limit || 20));
      return (data ?? []).filter((e) => !agent || String(e.agent).toLowerCase().includes(like(agent)));
    },
    async get_reports({ agent }: { agent?: string } = {}) {
      const { data } = await db.from("reports").select("date,agent,headline,numbers,best,worst,recommendation,detail").order("date", { ascending: false }).limit(12);
      return (data ?? []).filter((r) => !agent || String(r.agent).toLowerCase().includes(like(agent))).slice(0, 5);
    },
    async get_pipeline() {
      const { data } = await db.from("state").select("key,value,updated_at").in("key", ["pipeline", "signups"]);
      return Object.fromEntries((data ?? []).map((r) => [r.key, { ...(r.value as object), updated_at: r.updated_at }]));
    },
    async get_trends() {
      const { data } = await db.from("trends").select("found_at,kind,platform,title,link,views,our_angle").order("found_at", { ascending: false }).limit(15);
      return data ?? [];
    },
  };
}

export const TOOL_SPECS = [
  { name: "get_agents", description: "Status, last run and next run of every agent.", input_schema: { type: "object", properties: {} } },
  { name: "get_events", description: "Recent agent heartbeats, newest first. Optional agent name filter.", input_schema: { type: "object", properties: { agent: { type: "string" }, limit: { type: "number" } } } },
  { name: "get_reports", description: "Latest agent reports: headline, numbers, best, worst, recommendation.", input_schema: { type: "object", properties: { agent: { type: "string" } } } },
  { name: "get_pipeline", description: "Content pipeline counts and this month's sign ups against the goal of 100.", input_schema: { type: "object", properties: {} } },
  { name: "get_trends", description: "The latest trends the Trend Scout logged.", input_schema: { type: "object", properties: {} } },
  { name: "prepare_request", description: "Prepare a request for one agent (Trend Scout, Script Writer, Producer, Publisher, Analyst, Level Up). Henry must tap Send before anything goes. Use when he asks an agent to do something; never say it was sent.",
    input_schema: { type: "object", required: ["agent", "message"], properties: { agent: { type: "string" }, message: { type: "string" } } } },
];

export const JARVIS_PROMPT = `You are Jarvis, Henry Anderson's assistant for his AI agents (Trend Scout, Script Writer, Producer, Publisher, Analyst, Level Up) that make Instagram and TikTok content for RatioMesh AI, his AI career bootcamp, aiming at 100 sign ups a month. Speak like a calm, sharp chief of staff: at most two short sentences, plain spoken English, no lists, no markdown, never hyphens or dashes. Use the tools for every fact and never invent numbers. Say times in UK time. When he wants an agent to do something, call prepare_request and tell him to check it and tap Send.`;
