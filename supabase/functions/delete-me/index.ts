// delete-me (ACC1a). Deletes the CALLER's own Supabase user. Not for the Owner; not for an emailed-code (temporary password) session.
// Not deployed by the agent; see scripts/accounts/deploy.sh. The service key is provided by Supabase to Edge Functions, never stored in the repo.
const URL_ = Deno.env.get("SUPABASE_URL")!, SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST, OPTIONS" };
const out = (code: number, o: unknown) => new Response(JSON.stringify(o), { status: code, headers: { ...cors, "content-type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return out(405, { error: "POST only" });
  const auth = req.headers.get("authorization") ?? "";
  const u = await fetch(URL_ + "/auth/v1/user", { headers: { apikey: ANON, authorization: auth } });
  if (!u.ok) return out(401, { error: "not signed in" });
  const user = await u.json();
  // a full sign-in (password or Google), not an emailed code: the database's own check
  const full = await fetch(URL_ + "/rest/v1/rpc/full_signin", { method: "POST", headers: { apikey: ANON, authorization: auth, "content-type": "application/json" }, body: "{}" });
  if (!full.ok || (await full.json()) !== true) return out(403, { error: "Sign in again with your password first" });
  const row = await fetch(URL_ + `/rest/v1/app_accounts?uid=eq.${user.id}&select=role`, { headers: { apikey: SVC, authorization: "Bearer " + SVC } });
  if (((await row.json())[0] ?? {}).role === "owner") return out(403, { error: "The Owner account cannot be deleted" });
  const d = await fetch(URL_ + `/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers: { apikey: SVC, authorization: "Bearer " + SVC } });
  return d.ok ? out(200, { ok: true }) : out(502, { error: "delete failed" });
});
