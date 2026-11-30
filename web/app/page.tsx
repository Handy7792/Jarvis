"use client";
import { useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Conversation } from "@elevenlabs/client";
import { supabase } from "@/lib/supabase";
import { jarvisTools } from "@/lib/tools";
import { MARKUP, startJarvis } from "@/lib/jarvis-ui";

export default function Home() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const db = supabase();
    db.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (session === undefined) return null;
  return session ? <Jarvis session={session} /> : <Login />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  return (
    <div id="login">
      <form onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
        setSent(error ? error.message : "Check your email for the sign in link.");
      }}>
        <b style={{ fontWeight: 300, fontSize: 32 }}>Jarvis</b>
        <input type="email" required placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
        <button className="pill send" style={{ minHeight: 48, justifyContent: "center" }}>Send sign in link</button>
        <span style={{ color: "var(--dim)", fontSize: 14 }}>{sent}</span>
      </form>
    </div>
  );
}

function Jarvis({ session }: { session: Session }) {
  const host = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !host.current) return;
    started.current = true;
    host.current.innerHTML = MARKUP;
    const db = supabase();
    const auth = async () => ({ Authorization: `Bearer ${(await db.auth.getSession()).data.session?.access_token ?? session.access_token}` });
    startJarvis({
      db,
      tools: jarvisTools(db),
      ask: async (messages: { role: string; content: string }[]) => {
        const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json", ...(await auth()) }, body: JSON.stringify({ messages }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Ask failed");
        return j;
      },
      signedUrl: async () => {
        const r = await fetch("/api/voice/signed-url", { headers: await auth() });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Voice unavailable");
        return j as { token: string | null; signedUrl: string | null };
      },
      startVoice: (opts: any) => Conversation.startSession(opts),
    });
  }, [session]);
  return <div ref={host} />;
}
