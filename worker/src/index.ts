import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { Cron } from "croner";
import { db, heartbeat } from "./db.js";
import { scout } from "./agents/scout.js";
import { analyst } from "./agents/analyst.js";

// Agents this worker runs. The rest stay as Claude scheduled tasks until they move here.
const AGENTS = { scout, analyst } as const;
type AgentId = keyof typeof AGENTS;
const TZ = "Europe/London";
const running = new Set<string>();

async function runAgent(id: AgentId, request?: { id: string; message: string }) {
  if (running.has(id)) { console.log(`${id} already running, skipped`); return false; }
  running.add(id);
  const a = AGENTS[id], runId = randomUUID();
  await heartbeat({ agentId: id, agent: a.name, result: "Running", what: request ? `started for your request: ${request.message.slice(0, 160)}` : "started", runId, requestId: request?.id });
  try {
    const r = await a.run({ request: request?.message ?? null });
    await heartbeat({ agentId: id, agent: a.name, result: r.result, what: r.what, credits: r.credits, problems: r.problems, runId, requestId: request?.id });
    if (request) await db.from("requests").update({ status: r.result === "Pass" ? "done" : "failed", finished_at: new Date().toISOString(), result: r.summary.slice(0, 2000) }).eq("id", request.id);
    return true;
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 500);
    console.error(id, msg);
    await heartbeat({ agentId: id, agent: a.name, result: "Fail", what: "Run stopped with an error", problems: msg, runId, requestId: request?.id });
    if (request) await db.from("requests").update({ status: "failed", finished_at: new Date().toISOString(), result: msg }).eq("id", request.id);
    return false;
  } finally {
    running.delete(id);
  }
}

// Schedules come from the agents table, so you change them in one place.
const jobs: Cron[] = [];
async function schedule() {
  jobs.splice(0).forEach((j) => j.stop());
  const { data, error } = await db.from("agents").select("id,schedule,enabled").eq("runs_on", "worker");
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    if (!(row.id in AGENTS) || !row.schedule || !row.enabled) continue;
    const job = new Cron(row.schedule, { timezone: TZ, protect: true }, () => runAgent(row.id as AgentId).then(updateNextRuns));
    jobs.push(job);
  }
  await updateNextRuns();
  console.log(`scheduled: ${jobs.length} agents`);
}
async function updateNextRuns() {
  const { data } = await db.from("agents").select("id,schedule,enabled").eq("runs_on", "worker");
  for (const row of data ?? []) {
    const next = row.schedule && row.enabled ? new Cron(row.schedule, { timezone: TZ }).nextRun() : null;
    await db.from("agents").update({ next_run_at: next ? next.toISOString() : null, updated_at: new Date().toISOString() }).eq("id", row.id);
  }
}

// Requests Henry sends from Jarvis. Claim one at a time so two workers never run the same request.
async function pollRequests() {
  const { data } = await db.from("requests").select("id,agent_id,message").eq("status", "queued").in("agent_id", Object.keys(AGENTS)).order("created_at").limit(5);
  for (const r of data ?? []) {
    const { data: claimed } = await db.from("requests").update({ status: "running", picked_at: new Date().toISOString() }).eq("id", r.id).eq("status", "queued").select("id");
    if (!claimed?.length) continue;
    runAgent(r.agent_id as AgentId, { id: r.id, message: r.message }).then(updateNextRuns);
  }
}

async function main() {
  const once = process.argv.indexOf("--once");
  if (once > -1) {
    const id = process.argv[once + 1] as AgentId;
    if (!(id in AGENTS)) throw new Error(`Use --once ${Object.keys(AGENTS).join(" or ")}`);
    await runAgent(id);
    return;
  }
  await schedule();
  setInterval(() => pollRequests().catch((e) => console.error("poll", e.message)), 15000);
  setInterval(() => schedule().catch((e) => console.error("reschedule", e.message)), 10 * 60000);
  // Tiny health check for the host.
  createServer((_, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: true, running: [...running] })); })
    .listen(Number(process.env.PORT || 8080));
  console.log("Jarvis worker up");
}
main().catch((e) => { console.error(e); process.exit(1); });
