import { db, addReport } from "../db.js";
import { runWithTools, WRITING_RULES, type LocalTool } from "../claude.js";

export const scout = {
  id: "scout",
  name: "Trend Scout",
  async run(ctx: { request?: string | null }) {
    let added = 0, tags = 0, reported = false;
    const tools: LocalTool[] = [
      {
        name: "known_links",
        description: "Links already logged in the last 30 days, so you skip repeats.",
        input_schema: { type: "object", properties: {} },
        run: async () => {
          const { data } = await db.from("trends").select("link").gte("found_at", new Date(Date.now() - 30 * 864e5).toISOString());
          return (data ?? []).map((r) => r.link).filter(Boolean);
        },
      },
      {
        name: "add_trends",
        description: "Log new trends: breakout posts, news stories, or formats. Each needs a real source link.",
        input_schema: {
          type: "object", required: ["items"],
          properties: { items: { type: "array", items: { type: "object", required: ["kind", "title", "link", "why_it_works", "our_angle"], properties: {
            kind: { type: "string", enum: ["post", "news", "format"] }, platform: { type: "string" }, title: { type: "string" },
            link: { type: "string" }, creator: { type: "string" }, views: { type: "number" }, why_it_works: { type: "string" }, our_angle: { type: "string" } } } } },
        },
        run: async ({ items }) => {
          const { data, error } = await db.from("trends").upsert(items, { onConflict: "link", ignoreDuplicates: true }).select("id");
          if (error) throw new Error(error.message);
          added += data?.length ?? 0;
          return { added: data?.length ?? 0 };
        },
      },
      {
        name: "update_hashtags",
        description: "Record hashtags seen on breakout posts. New tags go in as Rotate.",
        input_schema: { type: "object", required: ["tags"], properties: { tags: { type: "array", items: { type: "string" } } } },
        run: async ({ tags: list }) => {
          const rows = (list as string[]).map((t) => ({ tag: t.replace(/^#/, "").toLowerCase(), last_seen: new Date().toISOString() }));
          const { error } = await db.from("hashtags").upsert(rows, { onConflict: "tag" });
          if (error) throw new Error(error.message);
          tags += rows.length;
          return { saved: rows.length };
        },
      },
      {
        name: "add_report",
        description: "Save your report for Henry and the Script Writer. Call once at the end.",
        input_schema: { type: "object", required: ["headline", "recommendation"], properties: {
          headline: { type: "string" }, numbers: { type: "string" }, best: { type: "string" }, recommendation: { type: "string" }, detail: { type: "string" } } },
        run: async (r) => { await addReport({ agentId: "scout", agent: "Trend Scout", ...r }); reported = true; return { ok: true }; },
      },
    ];
    const system = `You are Henry Anderson's Trend Scout for RatioMesh AI, his AI career bootcamp. Niche: career advice, getting hired, getting promoted, AI at work. Audience: UK, US and English speaking professionals aged 24 to 45. ${WRITING_RULES}`;
    const prompt = `Weekly scan, ${new Date().toDateString()}.
1. Call known_links first.
2. Search the web for career, hiring, layoffs and AI at work news from the last 7 days, UK first then US. Log 3 to 5 stories as kind "news" with their source links.
3. Search for breakout Instagram reels, TikToks and YouTube Shorts from the last 14 days in the niche (creators getting far more views than usual, viral formats, hooks). Log the strongest as kind "post" or "format", with views when the page states them.
4. Each row gets one line on why it works and one line on Henry's angle (he is a VP of Data Operations, PhD, has hired people, started with an unpaid internship and a tech support job).
5. Save hashtags seen on those posts with update_hashtags.
6. Call add_report: the headline, the numbers you found, the best example, and the 3 strongest angles for next week as the recommendation.
${ctx.request ? `\nHenry also asked: ${ctx.request}` : ""}
Finish with one short line on what you logged.`;
    const out = await runWithTools({ system, prompt, tools, webSearch: true, maxSearches: 12 });
    return {
      result: (added || reported ? "Pass" : "Fail") as "Pass" | "Fail",
      what: `${added} trends and ${tags} hashtags logged${reported ? ", report saved" : ""}`,
      credits: `${out.tokens.toLocaleString("en-GB")} Claude tokens`,
      problems: reported ? "" : "No report saved",
      summary: out.text,
    };
  },
};
