#!/usr/bin/env node
/* STAND-IN, NOT SUPABASE. A tiny in-memory Node server that mimics only the endpoints data/accounts.js calls, written from the contract in
   docs/accounts-plan.md (branch claude/plan-docs). It exists so the sign-in gate, Owner screen and notices can be tested with no network and no credentials.
   It does NOT implement the real database rules; those are tested by docs/acc-prototype/tests/run_db_tests.py against Postgres. Nothing here is a secret.
   Usage: node server.js [port]  (prints "STANDIN listening <url>").  Test hooks under /__standin/*.
   Mimicked rules (subset): Gmail password sign-up refused; password >= 12; first account = Owner (stands for migration 0002); a Member may change only
   display_name; Owner-only owner-admin, notices send/take-back and settings, each needing a full sign-in younger than 15 minutes; notices for 'some' are seen only
   by recipients; reads only for notices you can see; suspended accounts cannot refresh; temporary password (8 digits, works once) makes an 'otp' session that reads nothing. */
const http = require('http');
const crypto = require('crypto');

function createStandIn(opt) {
  opt = opt || {};
  const now = opt.now || (() => Date.now());
  const db = { users: {}, acc: {}, events: [], settings: { id: 1, allow_new_accounts: true, default_perms: { assets: true, settings: true, importExport: true, saved: true, learn: true } }, notices: [], recips: [], reads: [], tokens: {}, refresh: {}, codes: {}, seq: 1, sentMail: [] };
  const uid = () => crypto.randomUUID(), tok = () => crypto.randomBytes(16).toString('hex');
  const hash = (p) => crypto.createHash('sha256').update(String(p)).digest('hex');
  const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  const session = (u, method, signedIn) => { const a = tok(), r = tok(); db.tokens[a] = { uid: u.id, method, signedIn: signedIn || now() }; db.refresh[r] = { uid: u.id, method, signedIn: signedIn || now() }; return { access_token: a, refresh_token: r, user: { id: u.id, email: u.email } }; };
  const who = (req) => { const t = db.tokens[String(req.headers.authorization || '').replace('Bearer ', '')]; return t ? Object.assign({ acc: db.acc[t.uid] }, t) : null; };
  const full = (w) => w && (w.method === 'password' || w.method === 'oauth');
  const fresh = (w) => full(w) && now() - w.signedIn <= 15 * 60 * 1000;
  const isOwner = (w) => full(w) && w.acc && w.acc.role === 'owner' && w.acc.status === 'active';
  const ev = (a, t, b, af) => db.events.push({ id: db.seq++, at: new Date(now()).toISOString(), actor_uid: a, action: t, target_uid: b, before: null, after: af || null });
  const visible = (w, n) => isOwner(w) || (full(w) && w.acc && w.acc.status === 'active' && (n.audience === 'all' ? n.created_at >= w.acc.created_at : db.recips.some((x) => x.notice_id === n.id && x.uid === w.uid)));
  const q = (u, k) => { const v = u.searchParams.get(k); return v && v.startsWith('eq.') ? v.slice(3) : null; };

  function handle(req, res, body, u) {
    const p = u.pathname, w = who(req), m = req.method;
    if (m === 'OPTIONS') return send(res, 204);
    if (p === '/auth/v1/health') return send(res, 200, { name: 'standin' });
    if (p.startsWith('/__standin/')) { /* test hooks */
      if (p === '/__standin/age') { Object.keys(db.tokens).forEach((k) => { db.tokens[k].signedIn -= body.ms; }); return send(res, 200, {}); }
      if (p === '/__standin/mail') return send(res, 200, db.sentMail);
      if (p === '/__standin/state') return send(res, 200, { accounts: Object.keys(db.acc).length, notices: db.notices.length, events: db.events.length });
      return send(res, 404, {});
    }
    if (p === '/auth/v1/signup' && m === 'POST') {
      const e = String(body.email || '').toLowerCase();
      if (/@(gmail|googlemail)\.com$/.test(e)) return send(res, 422, { msg: 'Database error saving new user' });
      if (!db.settings.allow_new_accounts && Object.keys(db.acc).length) return send(res, 422, { msg: 'Signups not allowed' });
      if (String(body.password || '').length < 12) return send(res, 422, { msg: 'Password should be at least 12 characters' });
      if (Object.values(db.users).some((x) => x.email === e)) return send(res, 422, { msg: 'User already registered' });
      const user = { id: uid(), email: e, pw: hash(body.password) }; db.users[user.id] = user;
      const first = !Object.keys(db.acc).length; /* migration 0002 stands here: the first account is the Owner */
      db.acc[user.id] = { uid: user.id, display_name: String((body.data && body.data.display_name) || '').slice(0, 60), email: e, provider: 'email', role: first ? 'owner' : 'member', perms: Object.assign({}, db.settings.default_perms), status: 'active', require_setup: false, must_change_password: false, password_removed_at: null, created_at: new Date(now()).toISOString() };
      ev(user.id, 'signup', user.id, { role: db.acc[user.id].role });
      return send(res, 200, session(user, 'password'));
    }
    if (p === '/auth/v1/token' && m === 'POST') {
      if (u.searchParams.get('grant_type') === 'refresh_token') {
        const r = db.refresh[body.refresh_token]; if (!r) return send(res, 400, { error: 'invalid_grant' });
        if (db.acc[r.uid].status === 'suspended') return send(res, 400, { error: 'user_banned' });
        const s = session(db.users[r.uid], r.method, r.signedIn); return send(res, 200, s);
      }
      const us = Object.values(db.users).find((x) => x.email === String(body.email || '').toLowerCase() && x.pw === hash(body.password));
      if (!us) return send(res, 400, { error_description: 'Invalid login credentials' });
      if (db.acc[us.id].status === 'suspended') return send(res, 400, { error_description: 'User is banned' });
      return send(res, 200, session(us, 'password'));
    }
    if (p === '/auth/v1/logout') { delete db.tokens[String(req.headers.authorization || '').replace('Bearer ', '')]; return send(res, 204); }
    if (p === '/auth/v1/recover' && m === 'POST') { /* same 200 for unknown emails; the code is "mailed" into a test-only outbox */
      const us = Object.values(db.users).find((x) => x.email === String(body.email || '').toLowerCase());
      if (us && !/@(gmail|googlemail)\.com$/.test(us.email)) { const code = String(Math.floor(1e7 + Math.random() * 9e7)); db.codes[us.email] = { code, at: now() }; db.sentMail.push({ to: us.email, code }); }
      return send(res, 200, {});
    }
    if (p === '/auth/v1/verify' && m === 'POST') {
      const c = db.codes[String(body.email || '').toLowerCase()];
      if (!c || c.code !== body.token || now() - c.at > 15 * 60 * 1000) return send(res, 403, { msg: 'Token has expired or is invalid' });
      delete db.codes[body.email.toLowerCase()];
      const us = Object.values(db.users).find((x) => x.email === body.email.toLowerCase()); return send(res, 200, session(us, 'otp'));
    }
    if (p === '/auth/v1/user' && m === 'PUT') {
      if (!w) return send(res, 401, {}); if (String(body.password || '').length < 12) return send(res, 422, { msg: 'Password too short' });
      db.users[w.uid].pw = hash(body.password); db.acc[w.uid].must_change_password = false; return send(res, 200, { id: w.uid, email: db.users[w.uid].email });
    }
    if (p.startsWith('/rest/v1/')) {
      if (!w || !w.acc) return send(res, 401, { message: 'not signed in' });
      if (!full(w)) return send(res, 200, []); /* a code session reads nothing */
      if (w.acc.status !== 'active') return send(res, 200, []);
      const t = p.slice(9), owner = isOwner(w);
      if (t === 'app_accounts') {
        const id = q(u, 'uid');
        if (m === 'GET') { const l = Object.values(db.acc).filter((a) => (owner || a.uid === w.uid) && (!id || a.uid === id)).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); return send(res, 200, l); }
        if (m === 'PATCH') {
          const a = db.acc[id]; if (!a || (!owner && id !== w.uid)) return send(res, 200, []);
          const keys = Object.keys(body), allowed = owner && id !== w.uid ? ['perms', 'require_setup', 'display_name'] : owner ? ['display_name'] : ['display_name'];
          if (keys.some((k) => allowed.indexOf(k) < 0)) return send(res, 403, { message: 'column not allowed' });
          if (keys.length && !owner && !full(w)) return send(res, 403, {});
          if (keys.some((k) => k !== 'display_name') && !fresh(w)) return send(res, 403, { message: 'Confirm it\'s you' });
          if (body.display_name !== undefined && a.role !== 'owner' && /\bowner\b/i.test(body.display_name)) return send(res, 400, { message: 'name not allowed' });
          const before = JSON.stringify(keys.map((k) => a[k])); Object.assign(a, body); ev(w.uid, 'update', id, body); return send(res, 200, [a]);
        }
      }
      if (t === 'account_events') return send(res, 200, owner ? db.events.filter((e) => !q(u, 'target_uid') || e.target_uid === q(u, 'target_uid')).reverse() : []);
      if (t === 'app_settings') { if (!owner) return send(res, 200, []); if (m === 'PATCH') { if (!fresh(w)) return send(res, 403, {}); Object.assign(db.settings, body); } return send(res, 200, [db.settings]); }
      if (t === 'notices') {
        if (m === 'GET') return send(res, 200, db.notices.filter((n) => visible(w, n)).sort((a, b) => b.id - a.id));
        if (!owner || !fresh(w)) return send(res, 403, { message: 'owner with a fresh sign-in only' });
        if (m === 'POST') { const n = { id: db.seq++, title: body.title, body: body.body, audience: body.audience, sent_by: w.uid, created_at: new Date(now()).toISOString() }; db.notices.push(n); return send(res, 201, [n]); }
        if (m === 'DELETE') { const id = +q(u, 'id'); db.notices = db.notices.filter((n) => n.id !== id); db.recips = db.recips.filter((x) => x.notice_id !== id); db.reads = db.reads.filter((x) => x.notice_id !== id); return send(res, 204); }
      }
      if (t === 'notice_recipients' && m === 'POST') { if (!owner || !fresh(w)) return send(res, 403, {}); (Array.isArray(body) ? body : [body]).forEach((x) => db.recips.push(x)); return send(res, 201, []); }
      if (t === 'notice_reads') {
        if (m === 'GET') return send(res, 200, db.reads.filter((r) => owner || r.uid === w.uid));
        if (m === 'POST') { const n = db.notices.find((x) => x.id === body.notice_id); if (!n || !visible(w, n)) return send(res, 403, {}); if (db.reads.some((r) => r.notice_id === n.id && r.uid === w.uid)) return send(res, 409, {}); db.reads.push({ notice_id: n.id, uid: w.uid }); return send(res, 201, []); }
      }
      return send(res, 404, { message: 'unknown table' });
    }
    if (p === '/functions/v1/owner-admin' && m === 'POST') {
      if (!isOwner(w)) return send(res, 403, { error: 'owner only' }); if (!fresh(w)) return send(res, 403, { error: "Confirm it's you" });
      const a = db.acc[body.uid]; if (!a || a.role === 'owner') return send(res, 400, { error: 'not allowed' });
      if (body.action === 'suspend') a.status = 'suspended'; else if (body.action === 'restore') a.status = 'active';
      else if (body.action === 'temp-password') { const code = String(Math.floor(1e7 + Math.random() * 9e7)); db.codes[a.email] = { code, at: now() }; db.sentMail.push({ to: a.email, code }); a.must_change_password = true; }
      else if (body.action === 'remove') { delete db.acc[a.uid]; delete db.users[a.uid]; ev(w.uid, 'account deleted', a.uid); return send(res, 200, {}); } else return send(res, 400, { error: 'unknown action' });
      ev(w.uid, body.action, a.uid); return send(res, 200, {});
    }
    if (p === '/functions/v1/delete-me' && m === 'POST') {
      if (!full(w) || w.acc.role === 'owner') return send(res, 403, { error: 'not allowed' });
      delete db.acc[w.uid]; delete db.users[w.uid]; ev(null, 'account deleted', w.uid); return send(res, 200, {});
    }
    return send(res, 404, { message: 'standin: unknown ' + p });
  }
  const server = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => { b += c; });
    req.on('end', () => { let body = {}; try { body = b ? JSON.parse(b) : {}; } catch (e) {} try { handle(req, res, body, new URL(req.url, 'http://x')); } catch (e) { send(res, 500, { message: String(e) }); } });
  });
  return { server, db };
}
module.exports = { createStandIn };
if (require.main === module) {
  const s = createStandIn().server;
  s.listen(+process.argv[2] || 0, '127.0.0.1', () => console.log('STANDIN listening http://127.0.0.1:' + s.address().port));
}
