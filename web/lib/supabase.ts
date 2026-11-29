import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Browser client. Row level security limits it to the owner's data. */
export function supabase() {
  if (!client) client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}

/** Server client acting as the signed in person, from their access token. */
export function supabaseAs(accessToken: string) {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false },
  });
}

/** Checks the bearer token and that this person is the owner. */
export async function ownerFrom(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = supabaseAs(token);
  const { data } = await db.auth.getUser(token);
  if (!data.user) return null;
  const { data: owner } = await db.rpc("is_owner");
  return owner ? { db, user: data.user } : null;
}
