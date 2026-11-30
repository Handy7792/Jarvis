import { ownerFrom } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * Short lived credentials for the private ElevenLabs Jarvis agent:
 * a WebRTC conversation token (preferred, browser native audio) and a signed
 * WebSocket URL (fallback).
 */
export async function GET(req: Request) {
  const who = await ownerFrom(req);
  if (!who) return Response.json({ error: "Sign in as the owner" }, { status: 401 });
  const key = process.env.ELEVENLABS_API_KEY, agent = process.env.ELEVENLABS_AGENT_ID;
  if (!key || !agent) return Response.json({ error: "Voice is not set up yet" }, { status: 501 });
  const id = encodeURIComponent(agent), headers = { "xi-api-key": key };
  const [t, s] = await Promise.all([
    fetch(`https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${id}`, { headers }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) })),
    fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${id}`, { headers }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) })),
  ]);
  const token = t.ok ? t.j.token : null, signedUrl = s.ok ? s.j.signed_url : null;
  if (!token && !signedUrl) return Response.json({ error: t.j?.detail?.message || s.j?.detail?.message || "ElevenLabs refused" }, { status: 502 });
  return Response.json({ token, signedUrl });
}
