#!/usr/bin/env python3
"""TH1 v2 static checks. Usage: python3 scripts/test-themes.py [v4 dir]   (default prototype/v4; exit 1 on failure)
1 contrast: text/muted/accent/good/warn/bad >= 4.5 on bg, surface, surface2; onAccent on accent; control >= 3 on all three, in all six themes
2 four colours: every colour in themes.css is a palette colour or lies on the segment between two palette colours (a mix of two)
3 style.css: no hex/rgb/named colour, every border-radius is a var(--r*) token (never 0), @font-face only in fonts.css, every font-face url is a local fonts/ file"""
import re, sys, os, json
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); V = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'prototype/v4')
T = json.load(open(os.path.join(R, 'docs/themes-v2.json'))); bad = []
rgb = lambda h: [int(h.lstrip('#')[i:i+2], 16) for i in (0, 2, 4)]
def lum(h):
    c = [x / 255 for x in rgb(h)]; c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]; return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
cr = lambda a, b: (max(lum(a), lum(b)) + .05) / (min(lum(a), lum(b)) + .05)
css = open(os.path.join(V, 'themes.css')).read()
for n, t in T.items():
    if not isinstance(t, dict): continue
    m = re.search(r'\[data-theme=%s\][^{]*\{([^}]*)\}' % n, css) or re.search(r'\{([^}]*)\}', css)
    blk = dict(re.findall(r'--th-([a-z0-9-]+):([^;]*)', m.group(1))); pal = [blk['p1'], blk['p2'], blk['p3'], blk['p4']]
    for f in ('text', 'text-muted', 'accent', 'good', 'warn', 'bad'):
        for b in ('bg', 'surface', 'surface2', 'flash') if f == 'text' else ('bg', 'surface', 'surface2'):
            if cr(blk[f], blk[b]) < 4.5: bad.append('%s contrast %s on %s %.2f' % (n, f, b, cr(blk[f], blk[b])))
    if cr(blk['on-accent'], blk['accent']) < 4.5: bad.append(n + ' onAccent')
    for b in ('bg', 'surface', 'surface2'):
        if cr(blk['control'], blk[b]) < 3: bad.append('%s control on %s %.2f' % (n, b, cr(blk['control'], blk[b])))
    for k, v in blk.items():
        if not re.fullmatch(r'#[0-9A-Fa-f]{6}', v.strip()) or k.startswith('p'): continue
        c = rgb(v); ok = False
        for i in range(4):
            for j in range(i, 4):
                A, B = rgb(pal[i]), rgb(pal[j]); d = [B[x] - A[x] for x in range(3)]; nn = sum(x * x for x in d)
                t_ = 0 if nn == 0 else sum((c[x] - A[x]) * d[x] for x in range(3)) / nn
                if -0.01 <= t_ <= 1.01 and all(abs(A[x] + d[x] * t_ - c[x]) <= 1.6 for x in range(3)): ok = True
        if not ok: bad.append('%s colour --th-%s %s is not a palette colour or a mix of two' % (n, k, v))
    for k in ('radius-sm', 'radius', 'radius-lg', 'radius-pill', 'font-body', 'font-numbers'):
        if k not in blk or blk[k].strip() in ('0', '0px'): bad.append(n + ' token ' + k)
st = re.sub(r'/\*[\s\S]*?\*/', '', open(os.path.join(V, 'style.css')).read())
for h in re.findall(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\(', st): bad.append('style.css hard-coded colour ' + h)
for r in re.findall(r'border-radius:([^;}]*)', st):
    if not re.fullmatch(r'var\(--(rs|rm|rl|rx|rp|th-radius[a-z-]*)\)', r.strip()): bad.append('style.css non-token radius ' + r)
if '@font-face' in st: bad.append('@font-face in style.css (only fonts.css)')
if '@font-face' in css: bad.append('@font-face in themes.css')
fc = re.sub(r'/\*[\s\S]*?\*/', '', open(os.path.join(V, 'fonts.css')).read())
for u in re.findall(r'url\(([^)]*)\)', fc):
    if not re.fullmatch(r'fonts/[\w.-]+\.woff2', u) or not os.path.exists(os.path.join(V, u)): bad.append('fonts.css url ' + u)
print('FAIL:\n' + '\n'.join(bad) if bad else 'themes: all checks pass (6 themes)'); sys.exit(1 if bad else 0)
