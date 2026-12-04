# ACC1a independent review (grade B, f60335c, full run 20261204T043908-19025)
Gate is OFF by default; fix 1-2 before enabling for real users.
1. (medium-high) "Claim later" can say "Copied your old portfolio" when nothing was copied: claimStore returns already:true if the account's IndexedDB already holds a portfolio, claimLocalStorage skips existing keys, marker still set. Legacy data untouched. No test for claim-later.
2. (medium) acctBackupFile() returns true after a.click(); a silently blocked download (e.g. iOS PWA) counts as saved, then wipe proceeds.
3. (low-med) Edits made while a wipe is blocked are lost when onLate wipes; message does not say so.
4. (low-med) Test gaps: e2e does not check IndexedDB deletion, blocked path, wipe error path, beforeRemove throwing.
5. (low) rep-acct-vault (passkey) not removed on wipe.
6. (low) Claim-screen backup link holds only legacy localStorage keys, not the IndexedDB portfolio.
Also open: server SQL (owner_fresh, full_signin, tables, RLS) not in repo; Supabase paused, nothing deployed; remove keepalive 42501 allowance after go-live.
