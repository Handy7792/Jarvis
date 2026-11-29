import Anthropic from "@anthropic-ai/sdk";

export const anthropic = new Anthropic();
export const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const WEB_SEARCH = (process.env.ANTHROPIC_WEB_SEARCH_TOOL || "web_search_20260318") as "web_search_20260318";

export type LocalTool = {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  run: (input: any) => Promise<unknown>;
};

export const WRITING_RULES = `Rules for every word you write: UK English. Never use hyphens or dashes as punctuation. No inflated importance, no AI vocabulary (delve, landscape, tapestry, crucial, pivotal, seamless and the like), no "not X but Y" contrasts, no reflex lists of three, no vague sources, no hedging, no placeholders. Real numbers only: if a number is missing, say it is missing.`;

/**
 * Runs one agent turn with tools until Claude stops. Local tools run here;
 * web search runs on Anthropic's side. Returns Claude's final text and token use.
 */
export async function runWithTools(opts: {
  system: string; prompt: string; tools: LocalTool[]; webSearch?: boolean; maxSearches?: number; maxTurns?: number;
}) {
  const tools: any[] = opts.tools.map(({ run, ...t }) => t);
  if (opts.webSearch) tools.push({ type: WEB_SEARCH, name: "web_search", max_uses: opts.maxSearches ?? 8 });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.prompt }];
  let tokens = 0;
  for (let turn = 0; turn < (opts.maxTurns ?? 24); turn++) {
    const res = await anthropic.messages.create({ model: MODEL, max_tokens: 8000, system: opts.system, tools, messages });
    tokens += (res.usage?.input_tokens ?? 0) + (res.usage?.output_tokens ?? 0);
    messages.push({ role: "assistant", content: res.content as any });
    if (res.stop_reason === "pause_turn") continue;
    if (res.stop_reason !== "tool_use") {
      const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n").trim();
      return { text, tokens };
    }
    const results: any[] = [];
    for (const block of res.content as any[]) {
      if (block.type !== "tool_use") continue;
      const tool = opts.tools.find((t) => t.name === block.name);
      try {
        const out = tool ? await tool.run(block.input) : { error: "Unknown tool" };
        results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(out).slice(0, 60000) });
      } catch (e: any) {
        results.push({ type: "tool_result", tool_use_id: block.id, is_error: true, content: String(e?.message || e) });
      }
    }
    messages.push({ role: "user", content: results });
  }
  throw new Error("Stopped after too many tool turns");
}
