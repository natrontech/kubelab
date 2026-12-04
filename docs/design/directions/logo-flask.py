"""Generate docs/design/directions/logo-flask.html: the KubeLab flask mark and loader."""
import sys

# Geometry on a 64 grid. Walls run straight into the base corners, the corner
# control point sits where the wall extension meets the base, so the join is smooth.
import math
NECK_L, NECK_R, TOP, SHOULDER, BASE, FOOT, R = 25.5, 38.5, 10, 23, 55, 8, 6.5
_dx, _dy = FOOT - NECK_L, BASE - SHOULDER
_len = math.hypot(_dx, _dy)
_ex, _ey = FOOT - _dx / _len * R, BASE - _dy / _len * R   # where the wall starts to curve
OUTLINE = (f'M{NECK_L} {TOP} V{SHOULDER} L{_ex:.2f} {_ey:.2f} Q{FOOT} {BASE} {FOOT + R} {BASE} '
           f'H{64 - FOOT - R} Q{64 - FOOT} {BASE} {64 - _ex:.2f} {_ey:.2f} L{NECK_R} {SHOULDER} V{TOP}')
INSIDE = OUTLINE + ' Z'


def wave(y, amp, period=16, x0=-48, x1=112):
    half = period / 2
    d = f'M{x0} {y} Q{x0 + half / 2} {y - amp} {x0 + half} {y}'
    x = x0 + half
    while x < x1:
        x += half
        d += f' T{x} {y}'
    return d + f' V96 H{x0} Z'


_n = 0


def flask(glass='#fff', liquid='#ffd23f', back='#f2b01e', bubble='#fff', level=40,
          bubbles=True, anim='', stroke=5, glint=False, shadow=None):
    """anim: '' (static), 'swirl' (indeterminate loader), 'swirl fill' (progress loader)."""
    global _n
    _n += 1
    cid = f'in{_n}'
    b = ''
    if bubbles:
        b = (f'<rect class="bub" style="--rise:-8px" transform="translate(-1 -4.5) rotate(20 28 51.5)" x="25" y="48.5" width="6" height="6" rx="1.8" fill="{bubble}"/>'
             f'<rect class="bub b2" style="--rise:-9px" transform="translate(1.5 -2.5) rotate(-15 36.5 52)" x="34" y="49.5" width="5" height="5" rx="1.5" fill="{bubble}"/>'
             f'<rect class="bub b3" style="--rise:-10px" transform="translate(1 -9) rotate(35 31.5 52.5)" x="29.5" y="50.5" width="4" height="4" rx="1.2" fill="{bubble}"/>')
    g = (f'<path d="M16.5 46.5 L20.5 39.5" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" '
         f'stroke-linecap="round"/>') if glint else ''
    sh = (f'<ellipse class="shadow" cx="32" cy="59.4" rx="17" ry="2.2" fill="{shadow}"/>'
          if shadow else '')
    return f'''<svg viewBox="0 0 64 64" class="flask {anim}" aria-hidden="true">
<defs><clipPath id="{cid}"><path d="{INSIDE}"/></clipPath></defs>{sh}
<g class="glass"><g clip-path="url(#{cid})"><g class="level"><g class="fill"><g class="slosh">
<path class="wb" d="{wave(level, 1.4)}" fill="{back}"/>
<path class="wf" d="{wave(level + 1.2, 1.6)}" fill="{liquid}"/>{b}
</g></g></g></g>
<path d="{OUTLINE}" fill="none" stroke="{glass}" stroke-width="{stroke}" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M21 {TOP} H43" stroke="{glass}" stroke-width="{stroke}" stroke-linecap="round"/>{g}
</g></svg>'''


CSS = '''
*{box-sizing:border-box;margin:0}
body{font-family:Inter,sans-serif;max-width:1440px;margin:0 auto;padding:56px clamp(20px,6vw,96px) 80px;color:#121211;background:#fff}
h1{font-family:'Bricolage Grotesque';font-weight:800;font-size:40px;letter-spacing:-.03em}
h2{font-family:'Bricolage Grotesque';font-weight:800;font-size:20px;margin:48px 0 16px}
.lead{margin-top:8px;color:#3b3b37;max-width:640px;line-height:1.5}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:24px}
.tile{border-radius:28px;background:#2557d6;display:grid;place-items:center;aspect-ratio:1/1}
.tile.white{background:#f0f3fa}
.tile .flask{width:52%;height:52%}
.cap{margin-top:10px;font-size:14px;color:#66655e}
.lock{display:inline-flex;align-items:center;gap:10px;font-family:'Bricolage Grotesque';font-weight:800;letter-spacing:-.02em;color:#121211}
.lock.on-blue{color:#fff}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:32px;padding:32px;border-radius:28px;background:#f0f3fa}
.row.blue{background:#2557d6}
.icon{display:grid;place-items:center;background:#2557d6}
.boot{display:flex;align-items:center;gap:14px;background:#fff;border-radius:18px;padding:16px 22px;font-weight:600;box-shadow:0 1px 0 rgb(0 0 0 / .04)}
.boot small{display:block;font-weight:400;color:#66655e;font-size:13px}
.btn{display:inline-flex;align-items:center;gap:10px;background:#2557d6;color:#fff;border-radius:999px;padding:12px 20px;font-weight:600}

/* Motion. The glass swirls, the liquid stays level, the surface lags a little. */
.flask{overflow:visible}
.flask *{transform-box:view-box}
.swirl .glass{transform-origin:32px 52px;animation:swirl 2.4s ease-in-out infinite}
.swirl .level{transform-origin:32px 52px;animation:level 2.4s ease-in-out infinite}
.swirl .slosh{transform-origin:32px 42px;animation:slosh 2.4s ease-in-out -.25s infinite}
.swirl .shadow{transform-origin:32px 59.4px;animation:shadow 2.4s ease-in-out infinite}
.swirl .wf{animation:wave-l 1.5s linear infinite}
.swirl .wb{animation:wave-r 2.1s linear infinite}
.swirl .bub{transform-box:fill-box;transform-origin:center;animation:bubble 1.8s cubic-bezier(.4,0,.7,1) infinite;opacity:0}
.swirl .b2{animation-delay:.6s}
.swirl .b3{animation-delay:1.2s}
.fill .fill{animation:fill 6s cubic-bezier(.4,0,.2,1) infinite}
@keyframes swirl{0%,100%{transform:translateX(-1.2px) rotate(-7deg)}50%{transform:translateX(1.2px) rotate(7deg)}}
@keyframes level{0%,100%{transform:rotate(7deg)}50%{transform:rotate(-7deg)}}
@keyframes slosh{0%,100%{transform:rotate(2.5deg)}50%{transform:rotate(-2.5deg)}}
@keyframes shadow{0%,100%{transform:translateX(-1.5px) scaleX(.96)}50%{transform:translateX(1.5px) scaleX(.96)}}
@keyframes wave-l{from{transform:translateX(0)}to{transform:translateX(-16px)}}
@keyframes wave-r{from{transform:translateX(-16px)}to{transform:translateX(0)}}
@keyframes bubble{
 0%{opacity:0;transform:translateY(0) rotate(0) scale(.5)}
 12%{opacity:1}
 80%{opacity:1;transform:translateY(var(--rise)) rotate(40deg) scale(1)}
 92%,100%{opacity:0;transform:translateY(var(--rise)) rotate(45deg) scale(1.35)}}
@keyframes fill{0%{transform:translateY(12px)}85%,100%{transform:translateY(-6px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.bub{opacity:1!important}}
'''


def page():
    lock = lambda size, on_blue=False: (
        f'<span class="lock{" on-blue" if on_blue else ""}" style="font-size:{size}px;gap:{size*.35:.0f}px">'
        f'<span style="width:{size*1.35:.0f}px;height:{size*1.35:.0f}px;display:inline-block">'
        f'{flask(glass="#fff" if on_blue else "#2557d6", bubbles=False, glint=False, stroke=5.5)}</span>KubeLab</span>')
    icon = lambda px, r, stroke=5, bubbles=True: (
        f'<span class="icon" style="width:{px}px;height:{px}px;border-radius:{r}px">'
        f'<span style="width:{px*(.72 if px >= 64 else .88):.0f}px;height:{px*(.72 if px >= 64 else .88):.0f}px">'
        f'{flask(stroke=stroke, bubbles=bubbles, glint=False)}</span></span>')
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>KubeLab flask</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Inter:wght@400..700&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
<h1>The flask</h1>
<p class="lead">KubeLab is a lab. The flask holds your cluster; the square bubbles are its containers. While something loads, the glass swirls and the liquid stays level.</p>

<h2>Loader</h2>
<div class="grid">
 <div><div class="tile">{flask(anim="swirl", shadow="#1d46b0")}</div><p class="cap">Loading, on blue</p></div>
 <div><div class="tile white">{flask(glass="#2557d6", anim="swirl", shadow="#dce3f3")}</div><p class="cap">Loading, on light</p></div>
 <div><div class="tile">{flask(anim="swirl fill", shadow="#1d46b0")}</div><p class="cap">Progress: the level rises while the VM boots</p></div>
</div>

<h2>In the product</h2>
<div class="row">
 <div class="boot"><span style="width:40px;height:40px">{flask(glass="#2557d6", anim="swirl fill", stroke=5.5)}</span><div>Booting your lab · 3 s<small>Kubernetes basics · Run a pod</small></div></div>
 <span class="btn"><span style="width:20px;height:20px">{flask(anim="swirl", bubbles=False, glint=False, stroke=6)}</span>Starting</span>
</div>

<h2>Mark</h2>
<div class="row blue">{lock(40, True)}{lock(24, True)}</div>
<div class="row" style="margin-top:16px">{lock(40)}{lock(24)}{lock(17)}</div>

<h2>App icon and favicon</h2>
<div class="row">{icon(128, 30)}{icon(64, 15)}{icon(32, 8, 6.5, False)}{icon(16, 4, 8, False)}</div>
</body></html>'''


open(sys.argv[1], 'w').write(page())
