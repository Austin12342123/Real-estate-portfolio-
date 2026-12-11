  /* ---------- CAL2: calculator maths, pure (no DOM, no storage). E.calc = { evalExpr, fmt, round, tvm, npv, irr, cagr, pctChange, simpleInterest, compoundInterest }.
     evalExpr: a small hand-written parser (never eval / Function). Precedence low to high: + -, * /, unary minus, ^ (right to left), postfix ! and %. A missing ")" at the end is closed for you; "2pi", "2(3)" multiply; "200+10%" is 220 (a percent after + or - is a share of the number before it), "50%" alone is 0.5.
     Results are rounded to 12 significant digits, so 0.1+0.2 is 0.3 and sin(180 degrees) is 0. Errors: { ok:false, err } where err is 'incomplete' (ends half-typed: show nothing) or a short plain sentence.
     tvm: time value of money, HP 12C / TI BA II Plus style. 0 = pv(1+i)^n + pmt(1+i*b)((1+i)^n-1)/i + fv, i = I/Y / 100 / P/Y, b = 1 for payments at the start of a period. Money you receive is positive, money you pay is negative. ---------- */
  const CalcE = (() => {
    const sig = (v, d) => (isFinite(v) ? Number(v.toPrecision(d || 12)) : v);
    const FUN = { sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, ln: 1, log: 1, exp: 1, sqrt: 1, abs: 1, fact: 1 };
    const err = (m) => {
      const e = new Error(m);
      e.calc = true;
      return e;
    };
    function evalExpr(raw, o) {
      o = o || {};
      const deg = o.angle !== 'rad';
      const s = String(raw == null ? '' : raw)
        .toLowerCase()
        .replace(/[\s,$]/g, '')
        .replace(/[−–]/g, '-')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/π/g, 'pi')
        .replace(/√/g, 'sqrt');
      if (!s) return { ok: false, err: 'incomplete' };
      if (s.length > 200) return { ok: false, err: 'Too long' };
      let i = 0;
      const peek = () => s[i];
      const end = () => i >= s.length;
      function num() {
        const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
        if (!m) throw err(end() ? 'incomplete' : 'Check the math');
        i += m[0].length;
        return parseFloat(m[0]);
      }
      const trig = (f, v) => {
        let r;
        if (deg) {
          const a = ((v % 360) + 360) % 360;
          if (f === 'tan' && (a === 90 || a === 270)) throw err('Undefined');
          const rad = (a * Math.PI) / 180;
          r = f === 'sin' ? (a % 180 === 0 ? 0 : a === 90 ? 1 : a === 270 ? -1 : Math.sin(rad)) : f === 'cos' ? (a === 90 || a === 270 ? 0 : a === 0 ? 1 : a === 180 ? -1 : Math.cos(rad)) : a % 180 === 0 ? 0 : Math.tan(rad);
        } else {
          r = Math[f](v);
          if (f === 'tan' && Math.abs(Math.cos(v)) < 1e-12) throw err('Undefined');
          if (Math.abs(r) < 1e-12 && f !== 'tan') r = 0;
        }
        return r;
      };
      const fn = (f, v) => {
        switch (f) {
          case 'sin':
          case 'cos':
          case 'tan':
            return trig(f, v);
          case 'asin':
          case 'acos':
            if (v < -1 || v > 1) throw err('Out of range');
            return (deg ? 180 / Math.PI : 1) * Math[f](v);
          case 'atan':
            return (deg ? 180 / Math.PI : 1) * Math.atan(v);
          case 'ln':
            if (v <= 0) throw err('Out of range');
            return Math.log(v);
          case 'log':
            if (v <= 0) throw err('Out of range');
            return Math.log10(v);
          case 'exp':
            return Math.exp(v);
          case 'sqrt':
            if (v < 0) throw err('Out of range');
            return Math.sqrt(v);
          case 'abs':
            return Math.abs(v);
          default:
            return fact(v);
        }
      };
      function fact(v) {
        if (!(v >= 0) || v !== Math.floor(v)) throw err('Whole numbers from 0 to 170 only');
        if (v > 170) throw err('Too large (170! is the limit)');
        let r = 1;
        for (let k = 2; k <= v; k++) r *= k;
        return r;
      }
      function prim() {
        const c = peek();
        if (c === '(') {
          i++;
          const v = add().v;
          if (peek() === ')') i++;
          else if (!end()) throw err('Check the math');
          return v;
        }
        const m = /^[a-z]+/.exec(s.slice(i));
        if (m) {
          let w = m[0];
          if (w === 'pi') return (i += 2), Math.PI;
          if (w === 'ans') return (i += 3), o.ans || 0;
          if (w === 'e') return i++, Math.E;
          if (!FUN[w]) throw err('Check the math');
          i += w.length;
          if (peek() === '(') {
            i++;
            const v = add().v;
            if (peek() === ')') i++;
            else if (!end()) throw err('Check the math');
            return fn(w, v);
          }
          if (end()) throw err('incomplete');
          return fn(w, unary());
        }
        return num();
      }
      function post() {
        let v = prim(),
          pct = false;
        for (;;) {
          if (peek() === '!') (i++, (v = fact(v)), (pct = false));
          else if (peek() === '%') (i++, (v = v / 100), (pct = true));
          else break;
        }
        return { v, pct };
      }
      function pow() {
        const b = post();
        if (peek() === '^') {
          i++;
          const e = unary();
          if (b.v === 0 && e < 0) throw err('Cannot divide by zero');
          const r = Math.pow(b.v, e);
          if (!isFinite(r) || isNaN(r)) throw err(isNaN(r) ? 'Out of range' : 'Too large');
          return { v: r, pct: false };
        }
        return b;
      }
      function unary() {
        return unaryN().v;
      }
      function unaryN() {
        if (peek() === '-') return (i++, { v: -unaryN().v, pct: false });
        if (peek() === '+') return (i++, unaryN());
        return pow();
      }
      function term() {
        let a = unaryN();
        for (;;) {
          const c = peek();
          if (c === '*' || c === '/') {
            i++;
            const b = unaryN();
            if (c === '/' && b.v === 0) throw err('Cannot divide by zero');
            a = { v: c === '*' ? a.v * b.v : a.v / b.v, pct: false };
          } else if (c === '(' || (c && /[a-z\d.]/.test(c) && !end())) {
            const b = unaryN();
            a = { v: a.v * b.v, pct: false };
          } else break;
          if (!isFinite(a.v)) throw err('Too large');
        }
        return a;
      }
      function add() {
        let a = term();
        for (;;) {
          const c = peek();
          if (c !== '+' && c !== '-') break;
          i++;
          const b = term();
          const rhs = b.pct ? (a.v * b.v) : b.v;
          a = { v: sig(c === '+' ? a.v + rhs : a.v - rhs, 15), pct: false };
        }
        return a;
      }
      try {
        const r = add();
        if (!end()) throw err('Check the math');
        if (!isFinite(r.v)) throw err('Too large');
        return { ok: true, v: sig(r.v) === 0 ? 0 : sig(r.v) };
      } catch (e) {
        if (!e.calc) throw e;
        return { ok: false, err: e.message };
      }
    }
    /* Display text: 12 significant digits at most, no trailing zeros, e-notation for huge or tiny numbers, thousands commas on request. */
    function fmt(v, opt) {
      if (typeof v !== 'number' || !isFinite(v)) return '';
      let r = sig(v);
      if (r === 0) return '0';
      const a = Math.abs(r);
      if (a >= 1e15 || a < 1e-7) return r.toExponential().replace(/\.?0+e/, 'e');
      let t = String(r);
      if (/e/.test(t)) t = r.toFixed(12).replace(/\.?0+$/, '');
      if (opt && opt.group) {
        const p = t.split('.'),
          neg = p[0][0] === '-';
        const g = (neg ? p[0].slice(1) : p[0]).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        t = (neg ? '-' : '') + g + (p[1] != null ? '.' + p[1] : '');
      }
      return t;
    }
    /* ---- time value of money ---- */
    const pw = (i, n) => Math.pow(1 + i, n);
    const resid = (v, i) => {
      const b = v.begin ? 1 : 0;
      return i === 0 ? v.pv + v.pmt * v.n + v.fv : v.pv * pw(i, v.n) + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i + v.fv;
    };
    function solveRate(v, ppy) {
      const f = (i) => resid(v, i);
      const lo0 = -0.95,
        hi0 = 10;
      let prev = null,
        pf = null,
        a = null,
        b = null;
      const N = 4000;
      for (let k = 0; k <= N; k++) {
        const x2 = lo0 + (hi0 - lo0) * Math.pow(k / N, 3); /* denser near the low end, where real rates live */
        const y = f(x2);
        if (isFinite(y)) {
          if (pf != null && ((pf <= 0 && y >= 0) || (pf >= 0 && y <= 0))) {
            if (a == null || Math.abs(x2) < Math.abs(a)) (a = prev), (b = x2);
          }
          prev = x2;
          pf = y;
        }
      }
      if (a == null) return null;
      let l = a,
        h = b,
        fl = f(l);
      for (let k = 0; k < 200; k++) {
        const m = (l + h) / 2,
          fm = f(m);
        if ((fl <= 0 && fm <= 0) || (fl >= 0 && fm >= 0)) ((l = m), (fl = fm));
        else h = m;
      }
      return ((l + h) / 2) * ppy * 100;
    }
    /* which: 'n' | 'iy' | 'pv' | 'pmt' | 'fv'. v: { n, iy, pv, pmt, fv, ppy, begin } numbers (the one asked for is ignored). */
    function tvm(which, v) {
      const ppy = v.ppy > 0 ? v.ppy : 1,
        b = v.begin ? 1 : 0;
      for (const k of ['n', 'iy', 'pv', 'pmt', 'fv'])
        if (k !== which && !isFinite(v[k])) return { ok: false, err: 'Fill in the other four boxes' };
      const i = (v.iy || 0) / 100 / ppy;
      const w = Object.assign({}, v, { iy: v.iy || 0 });
      if (which !== 'n' && !(v.n > 0 && isFinite(v.n))) return { ok: false, err: 'N must be above 0' };
      let r;
      if (which === 'fv') r = i === 0 ? -(v.pv + v.pmt * v.n) : -(v.pv * pw(i, v.n) + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i);
      else if (which === 'pv') r = i === 0 ? -(v.fv + v.pmt * v.n) : -(v.fv + (v.pmt * (1 + i * b) * (pw(i, v.n) - 1)) / i) / pw(i, v.n);
      else if (which === 'pmt') r = i === 0 ? -(v.pv + v.fv) / v.n : (-(v.pv * pw(i, v.n) + v.fv) * i) / ((1 + i * b) * (pw(i, v.n) - 1));
      else if (which === 'n') {
        if (i === 0) {
          if (v.pmt === 0) return { ok: false, err: 'No answer: PMT cannot be 0 at a 0% rate' };
          r = -(v.pv + v.fv) / v.pmt;
        } else {
          const A = (v.pmt * (1 + i * b)) / i,
            q = (A - v.fv) / (A + v.pv);
          if (!(q > 0) || !isFinite(q)) return { ok: false, err: 'No answer with these numbers' };
          r = Math.log(q) / Math.log(1 + i);
        }
        if (!(r >= 0)) return { ok: false, err: 'No answer with these numbers' };
      } else if (which === 'iy') {
        r = solveRate(w, ppy);
        if (r == null) return { ok: false, err: 'No rate solves these numbers' };
      } else return { ok: false, err: 'Unknown key' };
      if (!isFinite(r)) return { ok: false, err: 'No answer with these numbers' };
      return { ok: true, v: r };
    }
    /* ---- cash flows: flows[0] is today (period 0), rate is a percent per period ---- */
    const npv = (ratePct, flows) => {
      const r = ratePct / 100;
      return flows.reduce((s, c, t) => s + c / pw(r, t), 0);
    };
    function irr(flows) {
      if (!flows.some((c) => c > 0) || !flows.some((c) => c < 0)) return null;
      const f = (r) => flows.reduce((s, c, t) => s + c / pw(r, t), 0);
      let prev = -0.99,
        pf = f(prev),
        best = null;
      for (let k = 1; k <= 6000; k++) {
        const x = -0.99 + 1000 * Math.pow(k / 6000, 4);
        const y = f(x);
        if (isFinite(y) && isFinite(pf) && ((pf <= 0 && y >= 0) || (pf >= 0 && y <= 0))) {
          let l = prev,
            h = x,
            fl = pf;
          for (let j = 0; j < 200; j++) {
            const m = (l + h) / 2,
              fm = f(m);
            if ((fl <= 0 && fm <= 0) || (fl >= 0 && fm >= 0)) ((l = m), (fl = fm));
            else h = m;
          }
          const root = (l + h) / 2;
          if (best == null || Math.abs(root) < Math.abs(best)) best = root;
          if (best != null && x > 0.5) break;
        }
        prev = x;
        pf = y;
      }
      return best == null ? null : best * 100;
    }
    const cagr = (a, b, years) => (a > 0 && b > 0 && years > 0 ? (Math.pow(b / a, 1 / years) - 1) * 100 : null);
    const pctChange = (a, b) => (a === 0 || !isFinite(a + b) ? null : ((b - a) / Math.abs(a)) * 100);
    const simpleInterest = (p, ratePct, years) => p * (ratePct / 100) * years;
    const compoundInterest = (p, ratePct, years, perYear) => {
      const m = perYear > 0 ? perYear : 1;
      return p * Math.pow(1 + ratePct / 100 / m, m * years) - p;
    };
    return { evalExpr, fmt, round: sig, tvm, npv, irr, cagr, pctChange, simpleInterest, compoundInterest };
  })();
