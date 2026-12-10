  /* ---------- Calculator (RN1): a small panel on <body> (fixed, never re-rendered with the pages, so a half-typed sum survives navigation). Two modes: Math (the same parser as the number boxes, so "650*3" gives the same answer there and here) and Loan (monthly payment from amount, rate and years, the engine's own level-payment formula). The panel touches no portfolio data. ---------- */
  const calcPay = (amount, ratePct, years) => {
    const L = Number(amount),
      y = Number(years),
      r = Number(ratePct);
    if (!(L > 0) || !(y > 0) || !(r >= 0) || !isFinite(L + y + r) || y > 100 || L > 1e12) return null;
    const n = Math.round(y * 12);
    if (n < 1) return null;
    const
      pay = E.pmt(L, r / 1200, n);
    return { pay, total: pay * n, interest: pay * n - L, n };
  };
  window.RepCalcPay = calcPay;
  const CALC = { mode: 'math', open: false, expr: '', lo: { a: '', r: '', y: '' } };
  const calcVal = (raw) => {
    const c = calcEval(raw);
    if (c.kind === 'plain') {
      const v = parseFloat(String(raw).replace(/[$,\s%]/g, ''));
      return isFinite(v) ? v : null;
    }
    return c.ok ? c.v : null;
  };
  const calcKeys = [
    ['C', 'C', 'fn'],
    ['(', '(', 'fn'],
    [')', ')', 'fn'],
    ['÷', '/', 'op'],
    ['7', '7'],
    ['8', '8'],
    ['9', '9'],
    ['×', '*', 'op'],
    ['4', '4'],
    ['5', '5'],
    ['6', '6'],
    ['−', '-', 'op'],
    ['1', '1'],
    ['2', '2'],
    ['3', '3'],
    ['+', '+', 'op'],
    ['0', '0'],
    ['.', '.'],
    ['⌫', 'B', 'fn'],
    ['=', '=', 'eq'],
  ];
  const calcShown = () => {
    const c = calcEval(CALC.expr);
    return !CALC.expr ? '' : c.kind === 'expr' ? (c.ok ? '= ' + grp2(c.v) : 'Check the math') : '';
  };
  const grp2 = (v) => (Math.abs(v) >= 1e15 ? String(v) : v.toLocaleString('en-US', { maximumFractionDigits: 4 }));
  const calcBody = () =>
    CALC.mode === 'math'
      ? `<input class="calc-in" type="text" inputmode="decimal" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" data-calc-expr value="${esc(CALC.expr)}" aria-label="Sum to work out" placeholder="650*3"><div class="calc-out" role="status" aria-live="polite" data-testid="calc-out">${esc(calcShown())}</div><div class="calc-keys">${calcKeys
          .map(([l, k, c]) => `<button type="button" class="calc-k ${c || ''}" data-calc-key="${k}" aria-label="${({ C: 'Clear', B: 'Delete last', '=': 'Equals', '/': 'Divide', '*': 'Times', '-': 'Minus', '+': 'Plus' })[k] || l}">${l}</button>`)
          .join('')}</div>`
      : `<div class="calc-loan" data-testid="calc-loan">${[
          ['a', 'Loan amount', '$', '250000'],
          ['r', 'Interest rate / yr', '%', '6.5'],
          ['y', 'Term (years)', '', '30'],
        ]
          .map(([k, l, u, ph]) => `<label class="f"><span class="lb">${l}</span><span class="iw">${u === '$' ? '<span class="pre">$</span>' : ''}<input type="text" inputmode="decimal" autocomplete="off" data-calc-lo="${k}" value="${esc(CALC.lo[k])}" placeholder="${ph}" aria-label="${l}">${u === '%' ? '<span class="suf">%</span>' : ''}</span></label>`)
          .join('')}<div class="calc-out" role="status" aria-live="polite" data-testid="calc-out">${esc(calcLoanText())}</div></div>`;
  function calcLoanText() {
    const a = calcVal(CALC.lo.a),
      r = calcVal(CALC.lo.r),
      y = calcVal(CALC.lo.y),
      p = a == null || r == null || y == null ? null : calcPay(a, r, y);
    return p ? `${$f(p.pay)} a month. Interest over the term: ${$f(p.interest)}.` : 'Fill in all three boxes.';
  }
  const calcRender = () => {
    let el = document.getElementById('calcpanel');
    if (!CALC.open) {
      if (el) el.remove();
      document.querySelectorAll('[data-calc-open][aria-expanded=true]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'calcpanel';
      el.className = 'calcpanel';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Calculator');
      el.setAttribute('data-testid', 'calc-panel');
      document.body.appendChild(el);
    }
    el.innerHTML = `<div class="calc-top"><div class="calc-mode" role="tablist" aria-label="Calculator mode">${[
      ['math', 'Math'],
      ['loan', 'Loan payment'],
    ]
      .map(([k, l]) => `<button type="button" role="tab" data-calc-mode="${k}" class="${CALC.mode === k ? 'on' : ''}" aria-selected="${CALC.mode === k}" data-testid="calc-mode-${k}">${l}</button>`)
      .join('')}</div><button type="button" class="ic" data-calc-close aria-label="Close the calculator" data-testid="calc-close">✕</button></div>${calcBody()}`;
    document.querySelectorAll('[data-calc-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
  };
  const calcLive = () => {
    const o = document.querySelector('#calcpanel [data-testid=calc-out]');
    if (o) o.textContent = CALC.mode === 'math' ? calcShown() : calcLoanText();
  };
  const calcSet = (open) => {
    CALC.open = open;
    calcRender();
    if (open) {
      const f = document.querySelector('#calcpanel input');
      if (f && !(window.matchMedia && matchMedia('(pointer:coarse)').matches)) f.focus();
    }
  };
  const calcEquals = () => {
    const c = calcEval(CALC.expr);
    if (c.kind === 'expr' && c.ok) CALC.expr = String(c.v);
    return c;
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-calc-open],[data-calc-close],[data-calc-mode],[data-calc-key]');
    if (!t) return;
    if (t.hasAttribute('data-calc-open')) return calcSet(!CALC.open);
    if (t.hasAttribute('data-calc-close')) return calcSet(false);
    if (t.hasAttribute('data-calc-mode')) {
      CALC.mode = t.dataset.calcMode;
      return calcRender();
    }
    const k = t.dataset.calcKey;
    CALC.expr = k === 'C' ? '' : k === 'B' ? CALC.expr.slice(0, -1) : k === '=' ? (calcEquals(), CALC.expr) : CALC.expr + k;
    const i = document.querySelector('#calcpanel [data-calc-expr]');
    if (i) i.value = CALC.expr;
    calcLive();
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#calcpanel')) return;
    if (t.hasAttribute('data-calc-expr')) CALC.expr = t.value;
    else if (t.dataset.calcLo) CALC.lo[t.dataset.calcLo] = t.value;
    calcLive();
  });
  document.addEventListener('keydown', (e) => {
    if (!CALC.open) return;
    if (e.key === 'Escape' && document.getElementById('calcpanel')) {
      calcSet(false);
      const b = document.querySelector('[data-calc-open]');
      if (b) b.focus();
    } else if (e.key === 'Enter' && e.target && e.target.hasAttribute && e.target.hasAttribute('data-calc-expr')) {
      e.preventDefault();
      calcEquals();
      e.target.value = CALC.expr;
      calcLive();
    }
  });
  window.RepCalcPanel = { state: CALC, set: calcSet };
