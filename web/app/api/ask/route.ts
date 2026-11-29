import Anthropic from "@anthropic-ai/sdk";
import { ownerFrom } from "@/lib/supabase";
import { jarvisTools, TOOL_SPECS, JARVIS_PROMPT } from "@/lib/tools";

export const runtime = "nodejs";
const anthropic = new Anthropic();

/** Typed questions: Claude answers with the same tools the voice agent uses. */
export async function POST(req: Request) {
  const who = await ownerFrom(req);
  if (!who) return Response.json({ error: "Sign in as the owner" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const history = (Array.isArray(body.messages) ? body.messages : []).slice(-8)
    .filter((m: any) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string");
  if (!history.length || history[history.length - 1].role !== "user") return Response.json({ error: "No question" }, { status: 400 });
  const tools = jarvisTools(who.db) as Record<string, (i: any) => Promise<unknown>>;
  let pending: { agent: string; message: string } | null = null;
  const system = `${JARVIS_PROMPT} Now is ${new Date().toISOString()}, UK time ${new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" })}.`;
  const messages: any[] = history.map((m: any) => ({ role: m.role, content: m.content }));
  for (let turn = 0; turn < 8; turn++) {
    const res = await anthropic.messages.create({ model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5", max_tokens: 600, system, tools: TOOL_SPECS as any, messages });
    messages.push({ role: "assistant", content: res.content });
    if (res.stop_reason !== "tool_use") {
      const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join(" ").replace(/[–—]/g, ",").trim();
      return Response.json({ text, request: pending });
    }
    const results: any[] = [];
    for (const b of res.content as any[]) {
      if (b.type !== "tool_use") continue;
      let out: unknown;
      if (b.name === "prepare_request") { pending = { agent: String(b.input.agent || ""), message: String(b.input.message || "") }; out = { shown_to_henry: true }; }
      else out = tools[b.name] ? await tools[b.name](b.input).catch((e) => ({ error: String(e?.message || e) })) : { error: "Unknown tool" };
      results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out).slice(0, 30000) });
    }
    messages.push({ role: "user", content: results });
  }
  return Response.json({ text: "That took too many steps. Try asking more simply.", request: pending });
}
