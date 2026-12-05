"""Generate docs/design/directions/logo-flask.html: the KubeLab flask, solid direction."""
import sys

BLUE, YELLOW, GREEN, LIGHT, INK = '#2557d6', '#ffd23f', '#5bd68a', '#f0f3fa', '#121211'
# One closed silhouette on a 64 grid: lip, neck, body. A 3-unit round-join stroke in the
# same colour softens the corners; the liquid is clipped to the bare path, so a thin rim
# of glass shows around it.
S = ('M22.5 8 H41.5 V12.5 H38 V25 L51.5 49.5 Q54.5 55 48 55 H16 Q9.5 55 12.5 49.5 '
     'L26 25 V12.5 H22.5 Z')
_n = 0


def flask(fg='#fff', bg=BLUE, level=40, bubbles='mark', anim=''):
    """bubbles: 'mark' (two static cut-outs), 'loader' (three that rise), False.
    anim: '' (static), 'loading', 'loading fill' (progress), 'ready'."""
    global _n
    _n += 1
    c = f'c{_n}'
    b = ''
    if bubbles == 'mark':
        b = (f'<rect x="24.5" y="44" width="6" height="6" rx="1.2" fill="{bg}"/>'
             f'<rect x="33.5" y="31" width="4" height="4" rx=".8" fill="{bg}"/>')
    elif bubbles:
        b = (f'<rect class="q" style="--dx:4.5px" x="24.5" y="44" width="6" height="6" rx="1.2" fill="{bg}"/>'
             f'<rect class="q q2" style="--dx:-3px" x="33" y="47" width="4.5" height="4.5" rx=".9" fill="{bg}"/>'
             f'<rect class="q q3" style="--dx:1px" x="29" y="49" width="3.5" height="3.5" rx=".7" fill="{bg}"/>')
    ship = (f'<rect class="ship" x="29" y="12" width="6" height="6" rx="1.2" fill="{GREEN}"/>'
            if 'ready' in anim else '')
    return f'''<svg viewBox="0 0 64 64" class="flask {anim}" aria-hidden="true">
<defs><clipPath id="{c}"><path d="{S}"/></clipPath></defs>{ship}
<path d="{S}" fill="{fg}" stroke="{fg}" stroke-width="3" stroke-linejoin="round"/>
<g clip-path="url(#{c})"><rect class="liq" x="0" y="{level}" width="64" height="40" fill="{YELLOW}"/></g>{b}
</svg>'''


CSS = f'''
*{{box-sizing:border-box;margin:0}}
body{{font-family:Inter,sans-serif;max-width:1440px;margin:0 auto;padding:56px clamp(20px,6vw,96px) 80px;color:{INK};background:#fff}}
h1{{font-family:'Bricolage Grotesque';font-weight:800;font-size:40px;letter-spacing:-.03em}}
h2{{font-family:'Bricolage Grotesque';font-weight:800;font-size:20px;margin:48px 0 16px}}
.lead{{margin-top:8px;color:#3b3b37;max-width:640px;line-height:1.5}}
.grid{{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}}
.tile{{border-radius:28px;background:{BLUE};display:grid;place-items:center;aspect-ratio:1/1}}
.tile.light{{background:{LIGHT}}}
.tile .flask{{width:48%;height:48%}}
.cap{{margin-top:10px;font-size:14px;color:#66655e}}
.lock{{display:inline-flex;align-items:baseline;font-family:'Bricolage Grotesque';font-weight:800;letter-spacing:-.03em;color:{INK}}}
.lock.on-dark{{color:#fff}}
.row{{display:flex;flex-wrap:wrap;align-items:center;gap:40px;padding:32px;border-radius:28px;background:{LIGHT}}}
.row+.row{{margin-top:16px}}
.row.blue{{background:{BLUE}}}
.row.dark{{background:{INK}}}
.icon{{display:grid;place-items:center;background:{BLUE}}}
.boot{{display:flex;align-items:center;gap:14px;background:#fff;border-radius:18px;padding:16px 22px;font-weight:600}}
.boot small{{display:block;font-weight:400;color:#66655e;font-size:13px}}
.btn{{display:inline-flex;align-items:center;gap:10px;background:{BLUE};color:#fff;border-radius:999px;padding:12px 20px;font-weight:600}}

/* Motion. The glass never moves. Cut-out bubbles rise and leave through the neck. */
.flask{{overflow:visible}}
.flask *{{transform-box:fill-box;transform-origin:center}}
.loading .q,.ready .q{{animation:rise 2.4s cubic-bezier(.45,0,.85,.55) infinite}}
.loading .q2,.ready .q2{{animation-delay:-.8s}}
.loading .q3,.ready .q3{{animation-delay:-1.6s}}
.fill .liq{{animation:fill 6s cubic-bezier(.4,0,.2,1) infinite}}
@keyframes rise{{
 0%{{transform:translate(0,0) scale(0)}}
 8%{{transform:translate(0,-1px) scale(1)}}
 100%{{transform:translate(var(--dx),-48px) scale(1)}}}}
@keyframes fill{{0%{{transform:translateY(16px)}}85%,100%{{transform:translateY(-6px)}}}}

/* Ready. The level rises, the liquid turns green, one container pops out of the neck. */
.ready .liq{{animation:r-fill 6s cubic-bezier(.4,0,.2,1) infinite,tint 6s linear infinite}}
.ready .q{{animation-name:rise,stop;animation-duration:2.4s,6s;animation-timing-function:cubic-bezier(.45,0,.85,.55),steps(1)}}
.ready .q2{{animation-delay:-.8s,0s}}
.ready .q3{{animation-delay:-1.6s,0s}}
.ready .ship{{animation:ship 6s infinite}}
@keyframes r-fill{{0%{{transform:translateY(16px)}}55%,90%{{transform:translateY(-3px)}}100%{{transform:translateY(16px)}}}}
@keyframes tint{{0%,58%{{fill:{YELLOW}}}59%,100%{{fill:{GREEN}}}}}
@keyframes stop{{0%,17%{{opacity:0}}18%,50%{{opacity:1}}51%,100%{{opacity:0}}}}
@keyframes ship{{
 0%,60%{{transform:translate(0,0) rotate(0);animation-timing-function:cubic-bezier(.3,0,.2,1)}}
 70%{{transform:translate(0,-15px) rotate(0);animation-timing-function:cubic-bezier(.2,0,.4,1)}}
 78%{{opacity:1;transform:translate(6px,-20px) rotate(50deg);animation-timing-function:cubic-bezier(.6,0,1,1)}}
 88%,100%{{opacity:0;transform:translate(12px,-14px) rotate(120deg)}}}}

@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}
'''


def page():
    def lock(size, fg=BLUE, bg=LIGHT, cls='', bubbles='mark'):
        box = size * 1.2
        return (f'<span class="lock {cls}" style="font-size:{size}px;gap:{size*.3:.0f}px">'
                f'<span style="width:{box:.0f}px;height:{box:.0f}px;position:relative;top:{box*7.5/64:.1f}px">'
                f'{flask(fg, bg, bubbles=bubbles)}</span>KubeLab</span>')

    def icon(px, r, bubbles='mark'):
        inner = px * (.72 if px >= 64 else .9)
        return (f'<span class="icon" style="width:{px}px;height:{px}px;border-radius:{r}px">'
                f'<span style="width:{inner:.0f}px;height:{inner:.0f}px">{flask(bubbles=bubbles)}</span></span>')

    return f'''<!doctype html><html><head><meta charset="utf-8"><title>KubeLab flask</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Inter:wght@400..700&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
<h1>The flask</h1>
<p class="lead">One flat shape. The liquid is a straight split, the square bubbles are its containers. While a lab boots, bubbles rise and leave through the neck. When the lab is ready, the liquid turns green and one container pops out.</p>

<h2>Loader</h2>
<div class="grid">
 <div><div class="tile">{flask(bubbles="loader", anim="loading")}</div><p class="cap">Loading, on blue</p></div>
 <div><div class="tile light">{flask(BLUE, LIGHT, bubbles="loader", anim="loading")}</div><p class="cap">Loading, on light</p></div>
 <div><div class="tile">{flask(bubbles="loader", anim="loading fill")}</div><p class="cap">Progress: the level rises while the VM boots</p></div>
 <div><div class="tile">{flask(bubbles="loader", anim="ready")}</div><p class="cap">Ready: the liquid turns green, one container pops out</p></div>
</div>

<h2>In the product</h2>
<div class="row">
 <div class="boot"><span style="width:40px;height:40px">{flask(BLUE, "#fff", bubbles="loader", anim="loading fill")}</span><div>Booting your lab · 3 s<small>Kubernetes basics · Run a pod</small></div></div>
 <div class="boot"><span style="width:40px;height:40px">{flask(BLUE, "#fff").replace(YELLOW, GREEN)}</span><div>Lab ready<small>Kubernetes basics · Run a pod</small></div></div>
 <span class="btn"><span style="width:22px;height:22px">{flask(bubbles="loader", anim="loading")}</span>Starting</span>
</div>

<h2>Mark</h2>
<div class="row blue">{lock(40, "#fff", BLUE, "on-dark")}{lock(24, "#fff", BLUE, "on-dark")}</div>
<div class="row">{lock(40)}{lock(24)}{lock(17, bubbles=False)}</div>
<div class="row dark">{lock(40, "#fff", INK, "on-dark")}{lock(24, "#fff", INK, "on-dark")}</div>

<h2>App icon and favicon</h2>
<div class="row">{icon(128, 30)}{icon(64, 15)}{icon(32, 8, False)}{icon(16, 4, False)}</div>
</body></html>'''


open(sys.argv[1], 'w').write(page())
