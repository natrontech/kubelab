"""Generate docs/design/directions/logo-modern.html: three modern takes on the flask."""
import sys

BLUE, YELLOW, LIGHT = '#2557d6', '#ffd23f', '#f0f3fa'
# Silhouette (closed) and outline (open neck). Corner controls sit on the wall extension.
S = 'M26 9 H38 V25 L51.5 49.5 Q54.5 55 48 55 H16 Q9.5 55 12.5 49.5 L26 25 Z'
O = 'M26 9 V25 L12.5 49.5 Q9.5 55 16 55 H48 Q54.5 55 51.5 49.5 L38 25 V9'
OW = 'M25 10 V25 L12 49.5 Q9 55 15.5 55 H48.5 Q55 55 52 49.5 L39 25 V10'   # wider neck for the stack
_n = 0


def uid():
    global _n
    _n += 1
    return f'c{_n}'


def solid(fg, bg, anim=''):
    """A. Solid: one flat shape, a straight liquid line, bubbles cut out as negative space."""
    c = uid()
    return f'''<svg viewBox="0 0 64 64" class="m solid {anim}" aria-hidden="true">
<defs><clipPath id="{c}"><path d="{S}"/></clipPath></defs>
<path d="{S}" fill="{fg}" stroke="{fg}" stroke-width="3" stroke-linejoin="round"/>
<rect clip-path="url(#{c})" x="0" y="40" width="64" height="30" fill="{YELLOW}"/>
<rect class="q" style="--dx:3px" x="24.5" y="44" width="6" height="6" rx="1.2" fill="{bg}"/>
<rect class="q q2" style="--dx:-2px" x="33.5" y="31" width="4" height="4" rx=".8" fill="{bg}"/>
</svg>'''


def stack(fg, anim=''):
    """B. Stack: the flask holds three containers instead of a liquid."""
    return f'''<svg viewBox="0 0 64 64" class="m stack {anim}" aria-hidden="true">
<g fill="{YELLOW}"><rect class="k k1" style="--x:5.25px;--y0:-45px;--y1:-18px" x="22.5" y="43.5" width="8.5" height="8.5" rx="1.6"/>
<rect class="k k2" style="--x:-5.25px;--y0:-45px;--y1:-18px" x="33" y="43.5" width="8.5" height="8.5" rx="1.6"/>
<rect class="k k3" style="--x:0px;--y0:-34px;--y1:-12px" x="27.75" y="33" width="8.5" height="8.5" rx="1.6"/></g>
<path d="{OW}" fill="none" stroke="{fg}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M20.5 10 H43.5" stroke="{fg}" stroke-width="5" stroke-linecap="round"/>
</svg>'''


def mono(fg, bg, anim=''):
    """C. Mono: one colour. A cut line marks the level, square bubbles are cut out below it."""
    return f'''<svg viewBox="0 0 64 64" class="m mono {anim}" aria-hidden="true">
<path d="{S}" fill="{fg}" stroke="{fg}" stroke-width="3" stroke-linejoin="round"/>
<rect class="cut" x="0" y="38" width="64" height="2.8" fill="{bg}"/>
<rect class="q" style="--dx:2px" x="25" y="45" width="5.5" height="5.5" rx="1.1" fill="{bg}"/>
<rect class="q q2" style="--dx:-1px" x="34" y="47.5" width="3.5" height="3.5" rx=".7" fill="{bg}"/>
</svg>'''


CSS = f'''
*{{box-sizing:border-box;margin:0}}
body{{font-family:Inter,sans-serif;max-width:1440px;margin:0 auto;padding:56px clamp(20px,6vw,96px) 80px;color:#121211;background:#fff}}
h1{{font-family:'Bricolage Grotesque';font-weight:800;font-size:40px;letter-spacing:-.03em}}
h2{{font-family:'Bricolage Grotesque';font-weight:800;font-size:24px;letter-spacing:-.02em;margin-top:20px}}
.lead{{margin-top:8px;color:#3b3b37;max-width:680px;line-height:1.5}}
.cols{{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:32px;margin-top:40px}}
.why{{margin-top:6px;color:#3b3b37;font-size:15px;line-height:1.45}}
.tile{{border-radius:28px;background:{BLUE};display:grid;place-items:center;aspect-ratio:4/3}}
.tile .m{{width:40%;height:auto;aspect-ratio:1}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}}
.pair .tile{{aspect-ratio:1}}
.pair .tile .m{{width:52%}}
.tile.light{{background:{LIGHT}}}
.row{{display:flex;flex-wrap:wrap;align-items:center;gap:20px;margin-top:12px;padding:20px 24px;border-radius:20px;background:{LIGHT}}}
.lock{{display:inline-flex;align-items:baseline;gap:8px;font-family:'Bricolage Grotesque';font-weight:800;letter-spacing:-.03em;font-size:28px}}
.lock .m{{width:34px;height:34px;position:relative;top:3px}}
.fav{{display:grid;place-items:center;background:{BLUE}}}
.m{{overflow:visible}}
.m *{{transform-box:fill-box;transform-origin:center}}

/* A. Cut-out bubbles rise and leave through the neck. */
.solid.go .q{{animation:rise 2.2s cubic-bezier(.5,0,.8,.6) infinite}}
.solid.go .q2{{animation-delay:-1.1s}}
@keyframes rise{{0%{{transform:translate(0,0) scale(0)}}10%{{transform:translate(0,-2px) scale(1)}}100%{{transform:translate(var(--dx),-44px) scale(1)}}}}
/* B. Containers drop in, hold, clear. */
.stack.go .k{{animation:drop 3.2s infinite}}
.stack.go .k2{{animation-delay:.35s}}
.stack.go .k3{{animation-delay:.7s}}
@keyframes drop{{
 0%{{opacity:0;transform:translate(var(--x),var(--y0)) scale(.6)}}
 5%{{opacity:1;transform:translate(var(--x),var(--y0)) scale(1);animation-timing-function:cubic-bezier(.5,0,1,1)}}
 16%{{transform:translate(var(--x),var(--y1));animation-timing-function:cubic-bezier(.2,.6,.4,1)}}
 21%,80%{{opacity:1;transform:translate(0,0) scale(1)}}
 92%,100%{{opacity:0;transform:translate(0,0) scale(.6)}}}}
/* C. Bubbles rise to the cut line and close. */
.mono.go .q{{animation:mrise 2s cubic-bezier(.5,0,.8,.6) infinite}}
.mono.go .q2{{animation-delay:-1s}}
@keyframes mrise{{0%{{transform:translate(0,0) scale(0)}}12%{{transform:translate(0,-1px) scale(1)}}80%{{transform:translate(var(--dx),-7px) scale(1)}}100%{{transform:translate(var(--dx),-8px) scale(0)}}}}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}
'''


def column(name, why, mark):
    """mark(fg, bg, anim) -> svg"""
    lock = lambda word: (f'<span class="lock">{mark(BLUE, LIGHT, "")}{word}</span>')
    fav = lambda px, r: (f'<span class="fav" style="width:{px}px;height:{px}px;border-radius:{r}px">'
                         f'<span style="width:{px*.86:.0f}px;height:{px*.86:.0f}px">{mark("#fff", BLUE, "")}</span></span>')
    return f'''<section>
<div class="tile">{mark("#fff", BLUE, "go")}</div>
<h2>{name}</h2><p class="why">{why}</p>
<div class="pair"><div class="tile">{mark("#fff", BLUE, "")}</div><div class="tile light">{mark(BLUE, LIGHT, "")}</div></div>
<div class="row">{lock("KubeLab")}{lock("kubelab")}</div>
<div class="row">{fav(64, 15)}{fav(32, 8)}{fav(16, 4)}</div>
</section>'''


def page():
    return f'''<!doctype html><html><head><meta charset="utf-8"><title>KubeLab flask, modern</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Inter:wght@400..700&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>
<h1>The flask, made modern</h1>
<p class="lead">Today's flask is drawn like a UI icon: a rounded outline, an overhanging lip, a wavy liquid and a drop shadow. These three drop the wave and the shadow. Flat shapes, straight lines, no wiggle.</p>
<div class="cols">
{column("A. Solid", "One flat shape. The liquid is a straight split. Bubbles are cut out of it and leave through the neck.", solid)}
{column("B. Stack", "The flask holds three containers instead of a liquid. While a lab boots they drop in one by one.", lambda fg, bg, a: stack(fg, a))}
{column("C. Mono", "One colour, works anywhere: print, dark mode, a 16 px tab. A cut line marks the level, the bubbles are cut out below it.", mono)}
</div>
</body></html>'''


open(sys.argv[1], 'w').write(page())
