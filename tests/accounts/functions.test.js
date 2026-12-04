/* ACC1a: static checks on the Edge Functions and the deploy script (they cannot run here: no Deno, and nothing may be deployed by the agent). */
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { execFileSync } from 'child_process';
const rd = (p) => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
describe('edge functions and deploy script', () => {
  const oa = rd('supabase/functions/owner-admin/index.ts'), dm = rd('supabase/functions/delete-me/index.ts'), dep = rd('scripts/accounts/deploy.sh');
  it('owner-admin checks owner_fresh with the CALLER token before using the service key, and refuses the Owner row', () => {
    expect(oa.indexOf('owner_fresh')).toBeGreaterThan(0); expect(oa.indexOf('owner_fresh')).toBeLessThan(oa.indexOf('svc(`/rest/v1/app_accounts'));
    expect(oa).toMatch(/cannot be changed here/); expect(oa).toMatch(/Confirm it's you/);
  });
  it('delete-me needs a full sign-in and refuses the Owner', () => { expect(dm).toMatch(/full_signin/); expect(dm).toMatch(/cannot be deleted/); });
  it('no secret is written in the repo files', () => { for (const s of [oa, dm, dep]) { expect(s).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/); expect(s).not.toMatch(/sbp_[A-Za-z0-9]{10,}/); expect(s).not.toMatch(/service_role['"]?\s*[:=]\s*['"][^'"]+/); } });
  it('deploy script adds no Authorization header and has a dry run that touches no network', () => {
    expect(dep).not.toMatch(/Authorization|Bearer/i);
    const out = execFileSync('bash', [new URL('../../scripts/accounts/deploy.sh', import.meta.url).pathname, '--dry-run']).toString();
    expect(out).toMatch(/DRY: POST https:\/\/api\.supabase\.com\/v1\/projects\/pygozujcllzjayjamxnl\/functions\/deploy\?slug=owner-admin/); expect(out).toMatch(/slug=delete-me/);
  });
  it('the project ref is the only config and it is not a secret', () => { const c = JSON.parse(rd('scripts/accounts/config.json')); expect(Object.keys(c).sort()).toEqual(['functions', 'note', 'supabaseProjectRef']); });
});
