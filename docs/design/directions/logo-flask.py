"""Generate docs/design/directions/logo-flask.html: the KubeLab flask mark and loader."""
import math
import sys

# Geometry on a 64 grid. Walls run straight into the base corners, the corner
# control point sits where the wall extension meets the base, so the join is smooth.
NECK_L, NECK_R, TOP, SHOULDER, BASE, FOOT, R = 25.5, 38.5, 10, 23, 55, 8, 6.5
_dx, _dy = FOOT - NECK_L, BASE - SHOULDER
_len = math.hypot(_dx, _dy)
_ex, _ey = FOOT - _dx / _len * R, BASE - _dy / _len * R   # where the wall starts to curve
OUTLINE = (f'M{NECK_L} {TOP} V{SHOULDER} L{_ex:.2f} {_ey:.2f} Q{FOOT} {BASE} {FOOT + R} {BASE} '
           f'H{64 - FOOT - R} Q{64 - FOOT} {BASE} {64 - _ex:.2f} {_ey:.2f} L{NECK_R} {SHOULDER} V{TOP}')
INSIDE = OUTLINE + ' Z'
GREEN, GREEN_BACK = '#5bd68a', '#2fae63'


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
          bubbles=True, anim='', stroke=6, rim=True, shadow=None, solid=False):
    """anim: '' (static), 'swirl' (loader), 'swirl fill' (progress), 'ready' (boot, then ready).
    bubbles: True (three that rise), 'mark' (the static pair of the logo), False."""
    global _n
    _n += 1
    cid = f'in{_n}'
    b = ''
    if bubbles == 'mark':
        b = (f'<rect transform="rotate(15 28.5 47)" x="25.5" y="44" width="6" height="6" rx="1.7" fill="{bubble}"/>'
             f'<rect transform="rotate(-20 36.5 45.5)" x="34.5" y="43.5" width="4" height="4" rx="1.2" fill="{bubble}"/>')
    elif bubbles:
        b = (f'<rect class="bub" style="--rise:-8px" transform="translate(-1 -4.5) rotate(20 28 51.5)" x="25" y="48.5" width="6" height="6" rx="1.8" fill="{bubble}"/>'
             f'<rect class="bub b2" style="--rise:-9px" transform="translate(1.5 -2.5) rotate(-15 36.5 52)" x="34" y="49.5" width="5" height="5" rx="1.5" fill="{bubble}"/>'
             f'<rect class="bub b3" style="--rise:-10px" transform="translate(1 -9) rotate(35 31.5 52.5)" x="29.5" y="50.5" width="4" height="4" rx="1.2" fill="{bubble}"/>')
    sh = (f'<ellipse class="shadow" cx="32" cy="59.4" rx="17" ry="2.2" fill="{shadow}"/>'
          if shadow else '')
    ship = (f'<rect class="ship" x="29.5" y="35.5" width="5" height="5" rx="1.4" fill="{bubble}"/>'
            if 'ready' in anim else '')
    lip = (f'<path d="M21 {TOP} H43" stroke="{glass}" stroke-width="{stroke}" stroke-linecap="round"/>'
           if rim else '')
    body = f'<path d="{INSIDE}" fill="{glass}"/>' if solid else ''
    return f'''<svg viewBox="0 0 64 64" class="flask {anim}" aria-hidden="true">
<defs><clipPath id="{cid}"><path d="{INSIDE}"/></clipPath></defs>{sh}
<g class="glass">{body}<g clip-path="url(#{cid})"><g class="level"><g class="fill"><g class="slosh">
<path class="wb" d="{wave(level, 1.4)}" fill="{back}"/>
<path class="wf" d="{wave(level + 1.2, 1.6)}" fill="{liquid}"/>{b}
</g></g></g></g>
<path d="{OUTLINE}" fill="none" stroke="{glass}" stroke-width="{stroke}" stroke-linecap="round" stroke-linejoin="round"/>{lip}{ship}
</g></svg>'''


CSS = '''
*{box-sizing:border-box;margin:0}
body{font-family:Inter,sans-serif;max-width:1440px;margin:0 auto;padding:56px clamp(20px,6vw,96px) 80px;color:#121211;background:#fff}
h1{font-family:'Bricolage Grotesque';font-weight:800;font-size:40px;letter-spacing:-.03em}
h2{font-family:'Bricolage Grotesque';font-weight:800;font-size:20px;margin:48px 0 16px}
.lead{margin-top:8px;color:#3b3b37;max-width:640px;line-height:1.5}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
.tile{border-radius:28px;background:#2557d6;display:grid;place-items:center;aspect-ratio:1/1}
.tile.white{background:#f0f3fa}
.tile .flask{width:52%;height:52%}
.cap{margin-top:10px;font-size:14px;color:#66655e}
.lock{display:inline-flex;align-items:baseline;gap:10px;font-family:'Bricolage Grotesque';font-weight:800;letter-spacing:-.02em;color:#121211}
.lock.on-blue{color:#fff}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:32px;padding:32px;border-radius:28px;background:#f0f3fa}
.row.blue{background:#2557d6}
.icon{display:grid;place-items:center;background:#2557d6}
.boot{display:flex;align-items:center;gap:14px;background:#fff;border-radius:18px;padding:16px 22px;font-weight:600;box-shadow:0 1px 0 rgb(0 0 0 / .04)}
.boot small{display:block;font-weight:400;color:#66655e;font-size:13px}
.btn{display:inline-flex;align-items:center;gap:10px;background:#2557d6;color:#fff;border-radius:999px;padding:12px 20px;font-weight:600}

/* Motion. The glass rocks on its base and lifts a little at each end.
   The liquid stays level, the surface lags behind. */
.flask{overflow:visible}
.flask *{transform-box:view-box}
.glass,.level{transform-origin:32px 52px}
.slosh{transform-origin:32px 42px}
.shadow{transform-origin:32px 59.4px}
.swirl .bub,.ready .bub,.ship{transform-box:fill-box;transform-origin:center}
.ship{opacity:0}

.swirl .glass{animation:swirl 2.4s ease-in-out infinite,bob 1.2s ease-in-out infinite}
.swirl .level{animation:level 2.4s ease-in-out infinite}
.swirl .slosh{animation:slosh 2.4s ease-in-out -.25s infinite}
.swirl .shadow{animation:shadow 2.4s ease-in-out infinite,shrink 1.2s ease-in-out infinite}
.swirl .wf{animation:wave-l 1.5s linear infinite}
.swirl .wb{animation:wave-r 2.1s linear infinite}
.swirl .bub{animation:bubble 1.9s cubic-bezier(.4,0,.7,1) infinite;opacity:0}
.swirl .b2{animation-duration:2.3s;animation-delay:.7s}
.swirl .b3{animation-duration:1.7s;animation-delay:1.3s}
.fill .fill{animation:fill 6s cubic-bezier(.4,0,.2,1) infinite}

@keyframes swirl{0%,100%{transform:translateX(-1.2px) rotate(-7deg)}50%{transform:translateX(1.2px) rotate(7deg)}}
@keyframes level{0%,100%{transform:rotate(7deg)}50%{transform:rotate(-7deg)}}
@keyframes slosh{0%,100%{transform:rotate(2.5deg)}50%{transform:rotate(-2.5deg)}}
@keyframes bob{0%,100%{translate:0 -.8px}50%{translate:0 0}}
@keyframes shadow{0%,100%{transform:translateX(-1.5px)}50%{transform:translateX(1.5px)}}
@keyframes shrink{0%,100%{scale:.9 1;opacity:.75}50%{scale:1 1;opacity:1}}
@keyframes wave-l{from{transform:translateX(0)}to{transform:translateX(-16px)}}
@keyframes wave-r{from{transform:translateX(-16px)}to{transform:translateX(0)}}
@keyframes bubble{
 0%{opacity:0;transform:translateY(0) rotate(0) scale(.5)}
 12%{opacity:1}
 80%{opacity:1;transform:translateY(var(--rise)) rotate(40deg) scale(1)}
 92%,100%{opacity:0;transform:translateY(var(--rise)) rotate(45deg) scale(1.35)}}
@keyframes fill{0%{transform:translateY(12px)}85%,100%{transform:translateY(-6px)}}

/* Ready. Two and a half swings while the level rises, the glass settles,
   the liquid turns green and one container leaves through the neck. */
.ready .glass{animation:r-swirl 6s ease-in-out infinite,r-bob 6s ease-in-out infinite}
.ready .level{animation:r-level 6s ease-in-out infinite}
.ready .slosh{animation:r-slosh 6s ease-in-out infinite}
.ready .fill{animation:r-fill 6s cubic-bezier(.4,0,.2,1) infinite}
.ready .shadow{animation:r-shadow 6s ease-in-out infinite}
.ready .wf{animation:wave-l 1.5s linear infinite,tint-f 6s linear infinite}
.ready .wb{animation:wave-r 2.1s linear infinite,tint-b 6s linear infinite}
.ready .bub{animation:r-bubble 6s cubic-bezier(.4,0,.7,1) infinite;opacity:0}
.ready .b2{animation-delay:.3s}
.ready .b3{animation-delay:.6s}
.ready .ship{animation:ship 6s infinite}

@keyframes r-swirl{
 0%,66%,100%{transform:translateX(0) rotate(0)}
 8%,44%{transform:translateX(-1.2px) rotate(-7deg)}
 26%{transform:translateX(1.2px) rotate(7deg)}
 53%{transform:translateX(.6px) rotate(4deg)}
 60%{transform:translateX(-.2px) rotate(-1.5deg)}}
@keyframes r-level{
 0%,66%,100%{transform:rotate(0)}
 8%,44%{transform:rotate(7deg)}
 26%{transform:rotate(-7deg)}
 53%{transform:rotate(-4deg)}
 60%{transform:rotate(1.5deg)}}
@keyframes r-slosh{
 0%,65%,100%{transform:rotate(0)}
 6%,42%{transform:rotate(2.5deg)}
 24%{transform:rotate(-2.5deg)}
 51%{transform:rotate(-1.6deg)}
 58%{transform:rotate(.7deg)}}
@keyframes r-bob{0%,17%,35%,53%,100%{translate:0 0}8%,26%,44%{translate:0 -.8px}}
@keyframes r-shadow{
 0%,53%,100%{transform:translateX(0);scale:1 1}
 8%,44%{transform:translateX(-1.5px);scale:.9 1}
 17%,35%{scale:1 1}
 26%{transform:translateX(1.5px);scale:.9 1}}
@keyframes r-fill{0%{transform:translateY(12px)}56%,90%{transform:translateY(-3px)}100%{transform:translateY(12px)}}
@keyframes tint-f{0%,59%{fill:#ffd23f}61%,100%{fill:#5bd68a}}
@keyframes tint-b{0%,59%{fill:#f2b01e}61%,100%{fill:#2fae63}}
@keyframes r-bubble{
 0%{opacity:0;transform:translateY(0) rotate(0) scale(.5)}
 3%{opacity:1}
 19%{opacity:1;transform:translateY(var(--rise)) rotate(40deg) scale(1)}
 23%{opacity:0;transform:translateY(var(--rise)) rotate(45deg) scale(1.35)}
 24%{opacity:0;transform:translateY(0) rotate(0) scale(.5)}
 27%{opacity:1}
 43%{opacity:1;transform:translateY(var(--rise)) rotate(40deg) scale(1)}
 47%,100%{opacity:0;transform:translateY(var(--rise)) rotate(45deg) scale(1.35)}}
@keyframes ship{
 0%,62%{opacity:0;transform:translate(0,0) rotate(0) scale(.4);animation-timing-function:ease-out}
 65%{opacity:1;transform:translate(0,-2px) rotate(0) scale(1);animation-timing-function:cubic-bezier(.5,0,1,1)}
 71%{opacity:1;transform:translate(0,-26px) rotate(0) scale(1);animation-timing-function:cubic-bezier(0,0,.4,1)}
 78%{opacity:1;transform:translate(6px,-41px) rotate(70deg) scale(1.15);animation-timing-function:cubic-bezier(.6,0,1,1)}
 87%,100%{opacity:0;transform:translate(13px,-36px) rotate(150deg) scale(.8)}}

@media (prefers-reduced-motion:reduce){*{animation:none!important}.bub{opacity:1!important}}
'''


def page():
    lock = lambda size, on_blue=False, bubbles='mark': (
        f'<span class="lock{" on-blue" if on_blue else ""}" style="font-size:{size}px;gap:{size*.35:.0f}px">'
        f'<span style="width:{size*1.2:.0f}px;height:{size*1.2:.0f}px;display:inline-block;position:relative;top:{size*1.2*5.75/64:.1f}px">'
        f'{flask(glass="#fff" if on_blue else "#2557d6", bubbles=bubbles, stroke=6.5)}</span>KubeLab</span>')
    icon = lambda px, r, stroke=6, bubbles='mark', rim=True, level=40, solid=False: (
        f'<span class="icon" style="width:{px}px;height:{px}px;border-radius:{r}px">'
        f'<span style="width:{px*(.72 if px >= 64 else .88):.0f}px;height:{px*(.72 if px >= 64 else .88):.0f}px">'
        f'{flask(stroke=stroke, bubbles=bubbles, rim=rim, level=level, solid=solid)}</span></span>')
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>KubeLab flask</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Inter:wght@400..700&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
<h1>The flask</h1>
<p class="lead">KubeLab is a lab. The flask holds your cluster; the square bubbles are its containers. While a lab boots, the glass swirls and the liquid stays level. When the lab is ready, the liquid turns green and one container leaves the flask.</p>

<h2>Loader</h2>
<div class="grid">
 <div><div class="tile">{flask(anim="swirl", shadow="#1d46b0")}</div><p class="cap">Loading, on blue</p></div>
 <div><div class="tile white">{flask(glass="#2557d6", anim="swirl", shadow="#cdd6ec")}</div><p class="cap">Loading, on light</p></div>
 <div><div class="tile">{flask(anim="swirl fill", shadow="#1d46b0")}</div><p class="cap">Progress: the level rises while the VM boots</p></div>
 <div><div class="tile">{flask(anim="ready", shadow="#1d46b0")}</div><p class="cap">Ready: the glass settles, the liquid turns green, one container ships</p></div>
</div>

<h2>In the product</h2>
<div class="row">
 <div class="boot"><span style="width:40px;height:40px">{flask(glass="#2557d6", anim="swirl fill", stroke=6.5)}</span><div>Booting your lab · 3 s<small>Kubernetes basics · Run a pod</small></div></div>
 <div class="boot"><span style="width:40px;height:40px">{flask(glass="#2557d6", liquid=GREEN, back=GREEN_BACK, bubbles="mark", stroke=6.5)}</span><div>Lab ready<small>Kubernetes basics · Run a pod</small></div></div>
 <span class="btn"><span style="width:20px;height:20px">{flask(anim="swirl", bubbles=False, stroke=7)}</span>Starting</span>
</div>

<h2>Mark</h2>
<div class="row blue">{lock(40, True)}{lock(24, True)}</div>
<div class="row" style="margin-top:16px">{lock(40)}{lock(24)}{lock(17, bubbles=False)}</div>

<h2>App icon and favicon</h2>
<div class="row">{icon(128, 30)}{icon(64, 15, 6.5)}{icon(32, 8, 6, False, True, 38, True)}{icon(16, 4, 7, False, True, 36, True)}</div>
</body></html>'''


open(sys.argv[1], 'w').write(page())
