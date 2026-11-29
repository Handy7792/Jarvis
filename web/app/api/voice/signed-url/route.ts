import { ownerFrom } from "@/lib/supabase";

export const runtime = "nodejs";

/** A short lived link that lets the browser talk to the private ElevenLabs Jarvis agent. */
export async function GET(req: Request) {
  const who = await ownerFrom(req);
  if (!who) return Response.json({ error: "Sign in as the owner" }, { status: 401 });
  const key = process.env.ELEVENLABS_API_KEY, agent = process.env.ELEVENLABS_AGENT_ID;
  if (!key || !agent) return Response.json({ error: "Voice is not set up yet" }, { status: 501 });
  const r = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agent)}`, { headers: { "xi-api-key": key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.signed_url) return Response.json({ error: j?.detail?.message || "ElevenLabs refused" }, { status: 502 });
  return Response.json({ signedUrl: j.signed_url });
}
