  /* ---------- Calculator (RN1, CAL2): its own full-screen page on <body> under the header (fixed, never re-rendered with the pages, so a half-typed sum survives navigation); it grows out of the header button (clip-path circle from the button, ~280ms; reduced motion = a short fade). Modes: Simple, Scientific (engine parser E.calc.evalExpr, no eval) and Financial (time value of money, cash flows NPV/IRR, growth, interest, and the Loan payment tool with the engine's level-payment formula). The panel touches no portfolio data. ---------- */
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
  const CX = E.calc;
  const modeLoad = () => {
    try {
      const m = localStorage.getItem('calc.mode');
      return m === 'sci' || m === 'fin' ? m : 'simple';
    } catch (e) {
      return 'simple';
    }
  };
  const modeSave = (m) => {
    try {
      localStorage.setItem('calc.mode', m);
    } catch (e) {}
  };
  const CALC = {
    mode: modeLoad(),
    open: false,
    expr: '',
    hist: '',
    fresh: false,
    ans: 0,
    mem: 0,
    hasMem: false,
    angle: 'deg',
    tool: 'tvm',
    tvm: { n: '', iy: '', pv: '', pmt: '', fv: '', ppy: '12', begin: false, full: {}, shown: {}, cpt: '', msg: '' },
    cf: { r: '', rows: ['', '', ''] },
    gr: { a: '', b: '', y: '', c: '', d: '' },
    ii: { p: '', r: '', y: '', m: '1' },
    lo: { a: '', r: '', y: '' },
  };
  const calcVal = (raw) => {
    const c = calcEval(raw);
    if (c.kind === 'plain') {
      const v = parseFloat(String(raw).replace(/[$,\s%]/g, ''));
      return isFinite(v) ? v : null;
    }
    return c.ok ? c.v : null;
  };
  /* keys: [label, key, class]; a key with no class is a digit */
  const PAD = [['C', 'C', 'fn'], ['⌫', 'B', 'fn'], ['%', '%', 'fn'], ['÷', '/', 'op'], ['7'], ['8'], ['9'], ['×', '*', 'op'], ['4'], ['5'], ['6'], ['−', '-', 'op'], ['1'], ['2'], ['3'], ['+', '+', 'op'], ['±', 'S', 'fn'], ['0'], ['.'], ['=', '=', 'eq']];
  const SCI = [
    ['MC', 'MC', 'mem'], ['MR', 'MR', 'mem'], ['M+', 'M+', 'mem'], ['M−', 'M-', 'mem'], ['DEG', 'DEG', 'mem'],
    ['(', '(', 'fn'], [')', ')', 'fn'], ['π', 'π', 'fn'], ['e', 'e', 'fn'], ['Ans', 'ans', 'fn'],
    ['sin', 'sin(', 'fn'], ['cos', 'cos(', 'fn'], ['tan', 'tan(', 'fn'], ['ln', 'ln(', 'fn'], ['log', 'log(', 'fn'],
    ['√', 'sqrt(', 'fn'], ['x²', '^2', 'fn'], ['xʸ', '^', 'fn'], ['1/x', 'INV', 'fn'], ['n!', '!', 'fn'],
    ['eˣ', 'e^(', 'fn'], ['|x|', 'abs(', 'fn'], ['sin⁻¹', 'asin(', 'fn'], ['cos⁻¹', 'acos(', 'fn'], ['tan⁻¹', 'atan(', 'fn'],
  ];
  const AL = { C: 'Clear', B: 'Delete last', '=': 'Equals', '/': 'Divide', '*': 'Times', '-': 'Minus', '+': 'Plus', S: 'Change sign', '%': 'Percent', MC: 'Memory clear', MR: 'Memory recall', 'M+': 'Add to memory', 'M-': 'Subtract from memory', 'sin(': 'Sine', 'cos(': 'Cosine', 'tan(': 'Tangent', 'ln(': 'Natural log', 'log(': 'Log base 10', 'sqrt(': 'Square root', '^2': 'Square', '^': 'To the power of', INV: 'One over x', '!': 'Factorial', 'e^(': 'e to the power of', 'abs(': 'Absolute value', 'asin(': 'Inverse sine', 'acos(': 'Inverse cosine', 'atan(': 'Inverse tangent', ans: 'Last answer', π: 'Pi', e: 'The number e', '(': 'Open bracket', ')': 'Close bracket', '.': 'Decimal point' };
  const keyBtn = ([l, k, c]) => {
    k = k || l;
    const lab = k === 'DEG' ? (CALC.angle === 'deg' ? 'DEG' : 'RAD') : l;
    const al = k === 'DEG' ? (CALC.angle === 'deg' ? 'Angles in degrees, tap for radians' : 'Angles in radians, tap for degrees') : AL[k] || l;
    return `<button type="button" class="calc-k ${c || ''}" data-calc-key="${esc(k)}" aria-label="${esc(al)}">${esc(lab)}</button>`;
  };
  const calcEv = (x) => CX.evalExpr(x, { angle: CALC.angle, ans: CALC.ans });
  const calcShown = () => {
    if (!CALC.expr || /^[\d.,−-]*$/.test(CALC.expr)) return { t: '', e: false };
    const c = calcEv(CALC.expr);
    return c.ok ? { t: '= ' + CX.fmt(c.v, { group: true }), e: false } : c.err === 'incomplete' ? { t: '', e: false } : { t: c.err, e: true };
  };
  const calcInd = () => (CALC.mode === 'sci' ? CALC.angle.toUpperCase() : '') + (CALC.hasMem ? ' M' : '');
  const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctTxt = (v) => CX.fmt(Number(v.toFixed(4)), { group: true }) + '%';
  const fld = (attr, k, label, val, ph, u, sub) =>
    `<label class="f"><span class="lb">${label}${sub ? `<small class="calc-sub">${sub}</small>` : ''}</span><span class="iw">${u === '$' ? '<span class="pre">$</span>' : ''}<input type="text" inputmode="decimal" autocomplete="off" ${attr}="${k}" value="${esc(val)}" placeholder="${ph}" aria-label="${esc(label)}">${u === '%' ? '<span class="suf">%</span>' : ''}</span></label>`;
  const outBox = (id, test) => `<div class="calc-out" role="status" aria-live="polite" data-calc-res="${id}"${test ? ` data-testid="${test}"` : ''}></div>`;
  const TV = [['n', 'N', 'payments in all', '360', ''], ['iy', 'I/Y', 'yearly rate', '6', '%'], ['pv', 'PV', 'value now', '300000', '$'], ['pmt', 'PMT', 'each payment', '-1798.65', '$'], ['fv', 'FV', 'value at the end', '0', '$']];
  const FT = [['tvm', 'TVM', 'Time value of money'], ['cf', 'Cash flows', 'NPV and IRR'], ['gr', 'Growth', 'Compound growth and percent change'], ['ii', 'Interest', 'Simple and compound interest'], ['lo', 'Loan', 'Loan payment']];
  const finBody = () => {
    const t = CALC.tool;
    let b = '';
    if (t === 'tvm') {
      const v = CALC.tvm;
      b = `<div class="card calc-card" data-testid="calc-tvm"><p class="calc-note">Money you receive is positive, money you pay out is negative. Fill in the boxes you know and tap Compute beside the one you want. A blank PV, PMT or FV counts as 0.</p>${TV.map(([k, l, s, ph, u]) => `<div class="calc-row">${fld('data-calc-tvm', k, l, v[k], ph, u, s)}<button type="button" class="btn calc-cpt${v.cpt === k ? ' on' : ''}" data-calc-solve="${k}" aria-label="Compute ${l}" data-testid="calc-cpt-${k}">Compute</button></div>`).join('')}<div class="calc-row">${fld('data-calc-tvm', 'ppy', 'P/Y', v.ppy, '12', '', 'payments a year')}</div><div class="seg" role="radiogroup" aria-label="When payments are made">${[[0, 'End of period'], [1, 'Start of period']].map(([k, l]) => `<button type="button" role="radio" aria-checked="${!!v.begin === !!k}" class="${!!v.begin === !!k ? 'on' : ''}" data-calc-begin="${k}">${l}</button>`).join('')}</div>${outBox('tvm', 'calc-out')}</div>`;
    } else if (t === 'cf') {
      b = `<div class="card calc-card" data-testid="calc-cf"><p class="calc-note">Money in is positive, money out is negative. Period 0 is today. NPV needs a rate for each period.</p>${fld('data-calc-cfr', 'r', 'Discount rate', CALC.cf.r, '8', '%', 'per period')}${CALC.cf.rows.map((v, i) => `<div class="calc-row">${fld('data-calc-cf', i, i ? 'Period ' + i : 'Period 0', v, i ? '300' : '-1000', '$', i ? '' : 'today')}<button type="button" class="ic calc-del" data-calc-cfdel="${i}" aria-label="Remove period ${i}"${CALC.cf.rows.length <= 2 ? ' disabled' : ''}>✕</button></div>`).join('')}<button type="button" class="btn plain" data-calc-cfadd data-testid="calc-cf-add">Add a period</button>${outBox('cf', 'calc-out')}</div>`;
    } else if (t === 'gr') {
      b = `<div class="card calc-card" data-testid="calc-gr"><b>Compound growth (CAGR)</b>${fld('data-calc-gr', 'a', 'Start value', CALC.gr.a, '100', '$')}${fld('data-calc-gr', 'b', 'End value', CALC.gr.b, '200', '$')}${fld('data-calc-gr', 'y', 'Years', CALC.gr.y, '5', '')}${outBox('cagr', 'calc-out')}</div><div class="card calc-card"><b>Percent change</b>${fld('data-calc-gr', 'c', 'From', CALC.gr.c, '80', '')}${fld('data-calc-gr', 'd', 'To', CALC.gr.d, '100', '')}${outBox('pct', 'calc-out-2')}</div>`;
    } else if (t === 'ii') {
      b = `<div class="card calc-card" data-testid="calc-ii">${fld('data-calc-ii', 'p', 'Principal', CALC.ii.p, '1000', '$')}${fld('data-calc-ii', 'r', 'Rate', CALC.ii.r, '5', '%', 'per year')}${fld('data-calc-ii', 'y', 'Years', CALC.ii.y, '10', '')}${fld('data-calc-ii', 'm', 'Compounded', CALC.ii.m, '12', '', 'times a year')}${outBox('int', 'calc-out')}</div>`;
    } else {
      b = `<div class="calc-loan card calc-card" data-testid="calc-loan">${[['a', 'Loan amount', '$', '250000'], ['r', 'Interest rate / yr', '%', '6.5'], ['y', 'Term (years)', '', '30']].map(([k, l, u, ph]) => fld('data-calc-lo', k, l, CALC.lo[k], ph, u)).join('')}${outBox('lo', 'calc-out')}</div>`;
    }
    return `<div class="seg calc-tools" role="tablist" aria-label="Financial tools">${FT.map(([k, l, d]) => `<button type="button" role="tab" class="${t === k ? 'on' : ''}" aria-selected="${t === k}" aria-label="${d}" data-calc-tool="${k}" data-testid="calc-tool-${k}">${l}</button>`).join('')}</div>${b}`;
  };
  const dispBody = () =>
    `<div class="calc-disp"><div class="calc-hist"><span data-calc-hist>${esc(CALC.hist)}</span><span class="calc-ind" data-calc-ind>${calcInd()}</span></div><input class="calc-in" type="text" inputmode="none" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" data-calc-expr value="${esc(CALC.expr)}" aria-label="Sum to work out" placeholder="0">${outBox('expr', 'calc-out')}</div>`;
  const calcBody = () =>
    CALC.mode === 'fin'
      ? `<div class="calc-fin">${finBody()}</div>`
      : CALC.mode === 'sci'
        ? `<div class="calc-pads"><div class="calc-keys five" style="--rows:5">${SCI.map(keyBtn).join('')}</div><div class="calc-keys" style="--rows:5">${PAD.map(keyBtn).join('')}</div></div>`
        : `<div class="calc-pads"><div class="calc-keys" style="--rows:5">${PAD.map(keyBtn).join('')}</div></div>`;
  const calcShell = () =>
    `<div class="calc-wrap ${CALC.mode}"><div class="calc-head"><div class="calc-top"><div class="seg calc-mode" data-i="${MODES.indexOf(CALC.mode)}" role="tablist" aria-label="Calculator mode"><span class="calc-slide" aria-hidden="true"></span>${[['simple', 'Simple'], ['sci', 'Scientific'], ['fin', 'Financial']].map(([k, l]) => `<button type="button" role="tab" data-calc-mode="${k}" class="${CALC.mode === k ? 'on' : ''}" aria-selected="${CALC.mode === k}" data-testid="calc-mode-${k}">${l}</button>`).join('')}</div><button type="button" class="ic calc-x" data-calc-close aria-label="Close the calculator" data-testid="calc-close">✕</button></div>${CALC.mode === 'fin' ? '' : dispBody()}</div><div class="calc-main" id="calcbody">${calcBody()}</div></div>`;
  /* live results: each [data-calc-res] box is worked out from the state; lines are plain text */
  const RES = {
    expr: () => {
      const s = calcShown();
      return { lines: s.t ? [s.t] : [], err: s.e };
    },
    lo: () => {
      const a = calcVal(CALC.lo.a),
        r = calcVal(CALC.lo.r),
        y = calcVal(CALC.lo.y),
        p = a == null || r == null || y == null ? null : calcPay(a, r, y);
      return { lines: [p ? `${$f(p.pay)} a month. Interest over the term: ${$f(p.interest)}.` : 'Fill in all three boxes.'] };
    },
    tvm: () => ({ lines: [CALC.tvm.msg || 'Tap Compute beside the box you want to find.'], err: CALC.tvm.err }),
    cf: () => {
      const fl = CALC.cf.rows.map((x) => (x === '' ? 0 : calcVal(x)));
      if (fl.some((x) => x == null)) return { lines: ['Check the amounts.'], err: true };
      const rate = calcVal(CALC.cf.r),
        i = CX.irr(fl);
      return { lines: [rate == null ? 'NPV: enter a discount rate.' : `NPV at ${CX.fmt(rate)}%: ${money(CX.npv(rate, fl))}`, i == null ? 'IRR needs at least one amount out (negative) and one in (positive).' : `IRR: ${pctTxt(i)} per period`] };
    },
    cagr: () => {
      const a = calcVal(CALC.gr.a),
        b = calcVal(CALC.gr.b),
        y = calcVal(CALC.gr.y),
        r = a == null || b == null || y == null ? null : CX.cagr(a, b, y);
      return { lines: [r == null ? 'Enter a start value, an end value (both above 0) and the years.' : `Grows ${pctTxt(r)} a year`] };
    },
    pct: () => {
      const a = calcVal(CALC.gr.c),
        b = calcVal(CALC.gr.d),
        r = a == null || b == null ? null : CX.pctChange(a, b);
      return { lines: [r == null ? 'Enter both numbers (the first cannot be 0).' : `Change: ${r > 0 ? '+' : ''}${pctTxt(r)}`] };
    },
    int: () => {
      const p = calcVal(CALC.ii.p),
        r = calcVal(CALC.ii.r),
        y = calcVal(CALC.ii.y),
        m = CALC.ii.m === '' ? 1 : calcVal(CALC.ii.m);
      if (p == null || r == null || y == null || m == null || !(m > 0)) return { lines: ['Fill in the principal, rate and years.'] };
      const s = CX.simpleInterest(p, r, y),
        c = CX.compoundInterest(p, r, y, m);
      return { lines: [`Simple interest: ${money(s)} (total ${money(p + s)})`, `Compound interest: ${money(c)} (total ${money(p + c)})`] };
    },
  };
  const calcLive = () => {
    document.querySelectorAll('#calcpanel [data-calc-res]').forEach((o) => {
      const r = RES[o.dataset.calcRes]();
      o.innerHTML = r.lines.map((l) => `<div>${esc(l)}</div>`).join('');
      o.classList.toggle('err', !!r.err);
    });
  };
  const calcSync = () => {
    const p = document.getElementById('calcpanel');
    if (!p) return;
    const i = p.querySelector('[data-calc-expr]');
    if (i && i.value !== CALC.expr) i.value = CALC.expr;
    const h = p.querySelector('[data-calc-hist]');
    if (h) h.textContent = CALC.hist;
    const d = p.querySelector('[data-calc-ind]');
    if (d) d.textContent = calcInd();
    const g = p.querySelector('[data-calc-key=DEG]');
    if (g) {
      g.textContent = CALC.angle === 'deg' ? 'DEG' : 'RAD';
      g.setAttribute('aria-label', CALC.angle === 'deg' ? 'Angles in degrees, tap for radians' : 'Angles in radians, tap for degrees');
    }
    calcLive();
  };
  /* ---- simple and scientific key presses ---- */
  const FN_END = /(asin|acos|atan|sin|cos|tan|ln|log|sqrt|abs|e\^)\($|ans$/;
  const calcEquals = () => {
    const c = calcEv(CALC.expr);
    if (c.ok) {
      CALC.hist = CALC.expr + ' =';
      CALC.expr = CX.fmt(c.v);
      CALC.ans = c.v;
      CALC.fresh = true;
    }
    return c;
  };
  const calcCur = () => {
    const c = calcEv(CALC.expr);
    return c.ok ? c.v : null;
  };
  function calcPress(k) {
    const e = CALC.expr;
    if (k === 'C') Object.assign(CALC, { expr: '', hist: '', fresh: false });
    else if (k === 'B') {
      if (CALC.fresh) Object.assign(CALC, { hist: '', fresh: false });
      const m = FN_END.exec(e);
      CALC.expr = m ? e.slice(0, e.length - m[0].length) : e.slice(0, -1);
    } else if (k === '=') calcEquals();
    else if (k === 'S') {
      if (/^[-−]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(e)) CALC.expr = /^[-−]/.test(e) ? e.slice(1) : '−' + e;
      else if (/\(−(\d*\.?\d*)\)$/.test(e)) CALC.expr = e.replace(/\(−(\d*\.?\d*)\)$/, '$1');
      else {
        const m = /(\d*\.?\d+|\d+\.)$/.exec(e);
        CALC.expr = m ? e.slice(0, e.length - m[0].length) + '(−' + m[0] + ')' : e + '−';
      }
      CALC.fresh = false;
    } else if (k === 'DEG') CALC.angle = CALC.angle === 'deg' ? 'rad' : 'deg';
    else if (k === 'MC') Object.assign(CALC, { mem: 0, hasMem: false });
    else if (k === 'M+' || k === 'M-') {
      const v = calcCur();
      if (v != null) Object.assign(CALC, { mem: CX.round(CALC.mem + (k === 'M+' ? v : -v), 15), hasMem: true });
    } else if (k === 'INV') {
      CALC.expr = e ? '1÷(' + e + ')' : '1÷(';
      CALC.fresh = false;
    } else {
      let t = k === 'MR' ? (CALC.mem < 0 ? '(−' + CX.fmt(-CALC.mem) + ')' : CX.fmt(CALC.mem)) : { '*': '×', '/': '÷', '-': '−' }[k] || k;
      if (k === 'MR' && !CALC.hasMem) t = '';
      const op = /^[+−×÷^!%]$/.test(t),
        cont = CALC.fresh && !op;
      let x = cont ? '' : e;
      if (cont) CALC.hist = '';
      if (/^[+×÷]$/.test(t) && /[+−×÷]$/.test(x)) x = x.slice(0, -1);
      else if (t === '−' && /[−+]$/.test(x)) x = x.slice(0, -1);
      CALC.expr = x.length > 150 ? x : x + t;
      CALC.fresh = false;
    }
    calcSync();
  }
  /* ---- financial: compute one TVM variable ---- */
  const tvNum = (k) => {
    const v = CALC.tvm;
    if (v.full[k] != null && v.shown[k] === v[k]) return v.full[k];
    return v[k] === '' ? null : calcVal(v[k]);
  };
  function calcSolve(k) {
    const v = CALC.tvm,
      a = {};
    for (const q of ['n', 'iy', 'pv', 'pmt', 'fv']) {
      const x = tvNum(q);
      a[q] = q === k ? NaN : x == null ? (q === 'pv' || q === 'pmt' || q === 'fv' ? 0 : NaN) : x;
    }
    const ppy = tvNum('ppy');
    a.ppy = ppy > 0 ? ppy : 1;
    a.begin = !!v.begin;
    const r = CX.tvm(k, a);
    v.err = !r.ok;
    if (!r.ok) v.msg = r.err;
    else {
      const d = k === 'n' || k === 'iy' ? 4 : 2,
        txt = CX.fmt(Number(r.v.toFixed(d)), { group: true }).replace(/,/g, '');
      v[k] = txt;
      v.full[k] = r.v;
      v.shown[k] = txt;
      v.cpt = k;
      const say = { n: `N = ${txt} payments (${CX.fmt(Number((r.v / a.ppy).toFixed(2)))} years at ${CX.fmt(a.ppy)} a year)`, iy: `I/Y = ${txt}% a year`, pv: `PV = ${money(r.v)}`, pmt: `PMT = ${money(r.v)} each period${r.v < 0 ? ' (you pay)' : ' (you receive)'}`, fv: `FV = ${money(r.v)}` };
      v.msg = say[k];
    }
    const p = document.getElementById('calcpanel');
    if (p) {
      const i = p.querySelector(`[data-calc-tvm=${k}]`);
      if (i && r.ok) i.value = v[k];
      p.querySelectorAll('[data-calc-solve]').forEach((b) => b.classList.toggle('on', r.ok && b.dataset.calcSolve === k));
    }
    calcLive();
  }
  /* ---- the panel: open (grows out of the header button), close, focus, scroll lock ---- */
  const calcBtn = () => document.querySelector('[data-calc-open]');
  const calcEl = () => document.getElementById('calcpanel');
  let calcFinish = null;
  const calcPlace = () => {
    const el = calcEl();
    if (el) el.style.setProperty('--calc-top', '0px'); /* CAL3: the calculator's own header covers the app header (it fills the screen from the very top) */
    if (CALC.open) document.querySelectorAll('[data-calc-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
  };
  const MODES = ['simple', 'sci', 'fin'];
  let calcPrevMode = -1;
  const calcRender = (focusSel) => {
    let el = calcEl();
    if (!el) {
      el = document.createElement('div');
      el.id = 'calcpanel';
      el.className = 'calcpanel';
      el.tabIndex = -1;
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Calculator');
      el.setAttribute('data-testid', 'calc-panel');
      document.body.appendChild(el);
    }
    el.innerHTML = calcShell();
    const mi = MODES.indexOf(CALC.mode),
      sl = el.querySelector('.calc-slide');
    if (sl && sl.animate && calcPrevMode >= 0 && calcPrevMode !== mi && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) sl.animate([{ transform: `translateX(${(calcPrevMode - mi) * 100}%)` }, { transform: 'translateX(0)' }], { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' });
    calcPrevMode = mi;
    calcPlace();
    calcSync();
    if (focusSel) {
      const f = el.querySelector(focusSel);
      if (f) f.focus({ preventScroll: true });
    }
    return el;
  };
  const calcBodyRender = (focusSel) => {
    const b = document.getElementById('calcbody');
    if (!b) return;
    b.innerHTML = calcBody();
    calcLive();
    const f = focusSel && b.querySelector(focusSel);
    if (f) f.focus({ preventScroll: true });
  };
  function calcAnimate(el, opening, done) {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el.animate) return done && done();
    let frames, opt;
    if (reduce) {
      frames = [{ opacity: 0 }, { opacity: 1 }];
      opt = { duration: 120, easing: 'linear' };
    } else {
      const b = calcBtn(),
        r = b && b.getBoundingClientRect(),
        top = parseFloat(el.style.getPropertyValue('--calc-top')) || 0,
        W = innerWidth,
        H = innerHeight - top,
        cx = r ? r.left + r.width / 2 : W - 32,
        cy = r ? r.top + r.height / 2 - top : -24,
        R = Math.hypot(Math.max(cx, W - cx), Math.max(Math.abs(cy), Math.abs(H - cy))) + 4;
      el.style.transformOrigin = cx + 'px ' + cy + 'px';
      frames = [
        { clipPath: `circle(${r ? Math.min(r.width, r.height) / 2 : 20}px at ${cx}px ${cy}px)`, transform: 'scale(.92)' },
        { clipPath: `circle(${R}px at ${cx}px ${cy}px)`, transform: 'scale(1)' },
      ];
      opt = { duration: opening ? 280 : 220, easing: opening ? 'cubic-bezier(.16,1,.3,1)' : 'cubic-bezier(.5,0,.75,0)' };
    }
    const a = el.animate(opening ? frames : frames.slice().reverse(), Object.assign({ fill: opening ? 'none' : 'forwards' }, opt));
    a.onfinish = a.oncancel = () => done && done();
  }
  function calcSet(open) {
    if (open === CALC.open) return;
    if (open) {
      if (calcFinish) calcFinish();
      CALC.open = true;
      calcPrevMode = -1;
      const el = calcRender();
      document.documentElement.classList.add('calc-lock');
      document.querySelectorAll('[data-calc-open]').forEach((b) => b.setAttribute('aria-expanded', 'true'));
      calcAnimate(el, true);
      const f = el.querySelector('[data-calc-expr]') || el.querySelector('input');
      const touch = window.matchMedia && matchMedia('(pointer:coarse)').matches;
      (f && !touch ? f : el).focus({ preventScroll: true });
    } else {
      CALC.open = false;
      const el = calcEl(),
        b = calcBtn();
      document.querySelectorAll('[data-calc-open]').forEach((x) => x.setAttribute('aria-expanded', 'false'));
      if (b) b.focus({ preventScroll: true });
      if (!el) return;
      el.setAttribute('inert', '');
      const fin = () => {
        calcFinish = null;
        el.remove();
        if (!CALC.open) document.documentElement.classList.remove('calc-lock');
      };
      calcFinish = fin;
      calcAnimate(el, false, fin);
    }
  }
  /* ---- events ---- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-calc-open],[data-calc-close],[data-calc-mode],[data-calc-key],[data-calc-tool],[data-calc-solve],[data-calc-begin],[data-calc-cfadd],[data-calc-cfdel]');
    if (!t) return;
    const d = t.dataset;
    if (t.hasAttribute('data-calc-open')) return calcSet(!CALC.open);
    if (t.hasAttribute('data-calc-close')) return calcSet(false);
    if ('calcMode' in d) {
      CALC.mode = d.calcMode;
      modeSave(CALC.mode);
      return calcRender('[data-calc-mode=' + d.calcMode + ']');
    }
    if ('calcKey' in d) return calcPress(d.calcKey);
    if ('calcTool' in d) {
      CALC.tool = d.calcTool;
      calcBodyRender();
      const tb = document.querySelector('#calcpanel [data-calc-tool=' + d.calcTool + ']');
      return tb && tb.focus({ preventScroll: true });
    }
    if ('calcSolve' in d) return calcSolve(d.calcSolve);
    if ('calcBegin' in d) {
      CALC.tvm.begin = d.calcBegin === '1';
      CALC.tvm.msg = '';
      return calcBodyRender('[data-calc-begin="' + d.calcBegin + '"]');
    }
    if (t.hasAttribute('data-calc-cfadd')) {
      CALC.cf.rows.push('');
      return calcBodyRender('[data-calc-cf="' + (CALC.cf.rows.length - 1) + '"]');
    }
    if ('calcCfdel' in d) {
      if (CALC.cf.rows.length > 2) CALC.cf.rows.splice(+d.calcCfdel, 1);
      return calcBodyRender('[data-calc-cfadd]');
    }
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#calcpanel')) return;
    const d = t.dataset;
    if ('calcExpr' in d) {
      const p = t.selectionStart,
        v = t.value.replace(/\*/g, '×').replace(/\//g, '÷').replace(/(\d|\))x(?=[\d(.])/gi, '$1×');
      if (v !== t.value) {
        t.value = v;
        if (p != null) t.setSelectionRange(p, p);
      }
      CALC.expr = t.value;
      CALC.fresh = false;
      CALC.hist = '';
      const h = document.querySelector('#calcpanel [data-calc-hist]');
      if (h) h.textContent = '';
    } else if ('calcLo' in d) CALC.lo[d.calcLo] = t.value;
    else if ('calcTvm' in d) {
      CALC.tvm[d.calcTvm] = t.value;
      if (CALC.tvm.cpt === d.calcTvm) CALC.tvm.cpt = '';
      CALC.tvm.msg = '';
      CALC.tvm.err = false;
      document.querySelectorAll('#calcpanel [data-calc-solve]').forEach((b) => b.classList.toggle('on', b.dataset.calcSolve === CALC.tvm.cpt));
    } else if ('calcCfr' in d) CALC.cf.r = t.value;
    else if ('calcCf' in d) CALC.cf.rows[+d.calcCf] = t.value;
    else if ('calcGr' in d) CALC.gr[d.calcGr] = t.value;
    else if ('calcIi' in d) CALC.ii[d.calcIi] = t.value;
    calcLive();
  });
  /* CAL3/FU1: a swipe anywhere on the calculator closes it. Touch events, passive. Taps, long-press selection, caret placement, slow drags and text selections never close it. A swipe that starts on an input/select/textarea closes only when it is clearly fast (>= 60px, <= 400ms, >= 0.3px/ms) and nothing in the box is selected. A vertical swipe on a panel that scrolls closes only when it starts with the panel at its scroll limit in that direction (top for a down swipe, bottom for an up swipe) and the panel did not move; otherwise it scrolls. Horizontal swipes always close. */
  (() => {
    let g = null;
    const FIELD = 'input,select,textarea,[contenteditable]';
    document.addEventListener('touchstart', (e) => {
      const p = calcEl();
      g = null;
      if (!CALC.open || !p || !e.target.closest || !e.target.closest('#calcpanel') || e.touches.length !== 1) return;
      const t = e.touches[0], fld = e.target.closest(FIELD);
      g = { x: t.clientX, y: t.clientY, t: Date.now(), st: p.scrollTop, fld, atTop: p.scrollTop <= 0, atBot: p.scrollTop + p.clientHeight >= p.scrollHeight - 1 };
    }, { passive: true });
    document.addEventListener('touchmove', (e) => { if (g && e.touches.length > 1) g = null; }, { passive: true });
    document.addEventListener('touchcancel', () => (g = null), { passive: true });
    document.addEventListener('touchend', (e) => {
      const s = g, p = calcEl();
      g = null;
      if (!s || !CALC.open || !p) return;
      const t = e.changedTouches[0],
        dx = t.clientX - s.x,
        dy = t.clientY - s.y,
        ax = Math.abs(dx),
        ay = Math.abs(dy),
        d = Math.max(ax, ay),
        ms = Math.max(1, Date.now() - s.t);
      let sel = window.getSelection && String(window.getSelection()).length > 0;
      if (s.fld) {
        try { if (s.fld.selectionStart !== s.fld.selectionEnd) sel = true; } catch (x) { /* a type without a selection (select, number) */ }
      }
      if (d < 60 || d < 1.5 * Math.min(ax, ay) || ms > 900 || d / ms < 0.1 || sel) return;
      if (s.fld && (ms > 400 || d / ms < 0.3)) return;
      if (ay > ax) {
        const scrolls = p.scrollHeight > p.clientHeight + 1;
        if (p.scrollTop !== s.st) return;
        if (scrolls && !(dy > 0 ? s.atTop : s.atBot)) return;
      }
      calcSet(false);
    }, { passive: true });
  })();
  const KEYMAP = { Enter: '=', '=': '=', Backspace: 'B', Delete: 'C', '*': '*', '/': '/', '-': '-', '+': '+', '.': '.', ',': '.', '(': '(', ')': ')', '^': '^', '%': '%', '!': '!' };
  let calcTabbed = false;
  document.addEventListener('pointerdown', () => (calcTabbed = false), true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') calcTabbed = true;
    if (!CALC.open) return;
    if (e.key === 'Escape' && calcEl()) {
      e.preventDefault();
      return calcSet(false);
    }
    if (e.ctrlKey || e.metaKey || e.altKey || CALC.mode === 'fin') return;
    const t = e.target,
      field = t && t.matches && t.matches('input,textarea,select');
    if (field) {
      if (e.key === 'Enter' && t.hasAttribute('data-calc-expr')) {
        e.preventDefault();
        calcPress('=');
      }
      return;
    }
    if (t && t !== document.body && !(t.closest && t.closest('#calcpanel'))) return;
    const onBtn = t && t.tagName === 'BUTTON' && calcTabbed; /* a key you reached with Tab keeps Enter = press it; after a tap or click Enter means equals */
    const k = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
    if (!k || (onBtn && (e.key === 'Enter' || e.key === '='))) return;
    e.preventDefault();
    calcPress(k);
  });
  const calcReplace = () => {
    if (CALC.open) requestAnimationFrame(() => requestAnimationFrame(calcPlace));
  };
  addEventListener('resize', calcReplace);
  addEventListener('hashchange', calcReplace);
  window.RepCalcPanel = { state: CALC, set: calcSet };
