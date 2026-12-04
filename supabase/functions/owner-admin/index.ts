// owner-admin (ACC1a). Owner-only. NOT DEPLOYED by the agent; deploy with scripts/accounts/deploy.sh when the orchestrator says so.
// Flow: the caller's own token must pass public.owner_fresh() (Owner + full sign-in in the last 15 minutes, checked by the database);
// only then is the service key (provided by Supabase to Edge Functions as SUPABASE_SERVICE_ROLE_KEY, never in the repo) used.
// Body: { action: "suspend" | "restore" | "temp-password" | "remove" | "last-signins", uid?: string }
const URL_ = Deno.env.get("SUPABASE_URL")!, SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST, OPTIONS" };
const out = (code: number, o: unknown) => new Response(JSON.stringify(o), { status: code, headers: { ...cors, "content-type": "application/json" } });
const svc = (path: string, init: RequestInit = {}) => fetch(URL_ + path, { ...init, headers: { apikey: SVC, authorization: "Bearer " + SVC, "content-type": "application/json", ...(init.headers || {}) } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return out(405, { error: "POST only" });
  const auth = req.headers.get("authorization") ?? "";
  const fresh = await fetch(URL_ + "/rest/v1/rpc/owner_fresh", { method: "POST", headers: { apikey: ANON, authorization: auth, "content-type": "application/json" }, body: "{}" });
  if (!fresh.ok || (await fresh.json()) !== true) return out(403, { error: "Confirm it's you" });
  let b: any; try { b = await req.json(); } catch { return out(400, { error: "bad json" }); }
  const action = String(b?.action ?? ""), uid = String(b?.uid ?? "");
  if (action === "last-signins") {
    const r = await svc("/auth/v1/admin/users?per_page=200"); const j = await r.json();
    return out(200, Object.fromEntries((j.users ?? []).map((u: any) => [u.id, u.last_sign_in_at])));
  }
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return out(400, { error: "uid required" });
  const rowR = await svc(`/rest/v1/app_accounts?uid=eq.${uid}&select=uid,role,email,provider`); const row = (await rowR.json())[0];
  if (!row) return out(404, { error: "no such account" });
  if (row.role === "owner") return out(403, { error: "The Owner account cannot be changed here" });
  if (action === "suspend" || action === "restore") {
    /* NOTE: the ban blocks new sign-ins and token refresh, but a JWT already issued stays valid until it expires (Supabase default 1 hour). The Owner screen says so. */
    const ban = action === "suspend" ? "876000h" : "none";
    const r = await svc(`/auth/v1/admin/users/${uid}`, { method: "PUT", body: JSON.stringify({ ban_duration: ban }) }); if (!r.ok) return out(502, { error: "ban failed" });
    const s = await svc(`/rest/v1/app_accounts?uid=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ status: action === "suspend" ? "suspended" : "active" }) });
    return s.ok ? out(200, { ok: true }) : out(502, { error: "status not saved" });
  }
  if (action === "temp-password") {
    if (row.provider === "google") return out(400, { error: "Google accounts have no password" });
    const r = await fetch(URL_ + "/auth/v1/recover", { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email: row.email }) });
    if (!r.ok && r.status !== 429) return out(502, { error: "could not send" });
    await svc(`/rest/v1/app_accounts?uid=eq.${uid}`, { method: "PATCH", body: JSON.stringify({ must_change_password: true }) });
    return out(200, { ok: true });
  }
  if (action === "remove") { const r = await svc(`/auth/v1/admin/users/${uid}`, { method: "DELETE" }); return r.ok ? out(200, { ok: true }) : out(502, { error: "delete failed" }); }
  return out(400, { error: "unknown action" });
});
