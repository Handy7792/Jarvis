import { db, addReport, mergeState, recentReports } from "../db.js";
import { runWithTools, WRITING_RULES, type LocalTool } from "../claude.js";
import { instagramReady, accountInsights, recentMedia } from "../instagram.js";

export const analyst = {
  id: "analyst",
  name: "Analyst",
  async run(ctx: { request?: string | null }) {
    let reported = false, headline = "";
    const tools: LocalTool[] = [
      {
        name: "instagram_account",
        description: "Instagram account totals for @dr_henryanderson over the last N days.",
        input_schema: { type: "object", required: ["days"], properties: { days: { type: "number" } } },
        run: async ({ days }) => instagramReady() ? accountInsights(days) : { missing: "Instagram is not connected to the worker yet (IG_USER_ID, IG_ACCESS_TOKEN)" },
      },
      {
        name: "instagram_posts",
        description: "Each Instagram post from the last N days with views, reach, likes, comments, saves and shares.",
        input_schema: { type: "object", required: ["days"], properties: { days: { type: "number" } } },
        run: async ({ days }) => instagramReady() ? recentMedia(days) : { missing: "Instagram is not connected to the worker yet" },
      },
      {
        name: "pipeline_and_signups",
        description: "Current pipeline counts and this month's sign ups.",
        input_schema: { type: "object", properties: {} },
        run: async () => { const { data } = await db.from("state").select("key,value").in("key", ["pipeline", "signups"]); return data; },
      },
      {
        name: "last_reports",
        description: "The last 7 reports from every agent, so you can compare with earlier days.",
        input_schema: { type: "object", properties: {} },
        run: async () => recentReports(undefined, 7),
      },
      {
        name: "add_report",
        description: "Save today's report. Call once.",
        input_schema: { type: "object", required: ["headline", "numbers", "recommendation"], properties: {
          headline: { type: "string" }, numbers: { type: "string" }, best: { type: "string" }, worst: { type: "string" },
          recommendation: { type: "string" }, detail: { type: "string" } } },
        run: async (r) => { await addReport({ agentId: "analyst", agent: "Analyst", ...r }); reported = true; headline = String(r.headline || ""); return { ok: true }; },
      },
    ];
    const system = `You are Henry Anderson's Analyst for RatioMesh AI social content on Instagram (@dr_henryanderson) and TikTok. Targets: 4,500 Instagram views a week on keyword posts, 3% keyword comments (the HACK keyword), 50% DM clicks, 15% trial starts, 100 sign ups a month. ${WRITING_RULES}`;
    const prompt = `Morning report for ${new Date().toDateString()}.
1. Pull Instagram account numbers for 1 day and 7 days, and every post from the last 7 days.
2. Read pipeline_and_signups and last_reports.
3. Call add_report with: a one sentence headline against target, yesterday's and the 7 day numbers, the best and worst post of the week with links and why, and one or two recommendations the Script Writer can act on (a hook style, a pillar, a time slot or a format to do more or less of). Numbers you could not get stay out, and you say which.
${ctx.request ? `\nHenry also asked: ${ctx.request}` : ""}
Finish with one short line: the headline and the recommendation.`;
    const out = await runWithTools({ system, prompt, tools });
    await mergeState("analyst", { last_run: new Date().toISOString() });
    return {
      result: (reported ? "Pass" : "Fail") as "Pass" | "Fail",
      what: reported ? (headline || out.text.split("\n")[0]).slice(0, 300) : "No report saved",
      credits: `${out.tokens.toLocaleString("en-GB")} Claude tokens`,
      problems: instagramReady() ? "" : "Instagram not connected to the worker yet, so no numbers",
      summary: out.text,
    };
  },
};
