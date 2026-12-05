// Renders the link preview cards (src/lib/og.ts) to static/og/*.png and the GitHub
// social preview to assets/social-preview.png, in the Playwright Chromium the e2e
// tests already use. Run from apps/web: `make og`.
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { loadContent } from '../src/lib/server/content.ts';
import { cards, type Card } from '../src/lib/og.ts';

const font = (pkg: string, file: string) =>
	`url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource-variable/${pkg}/files/${file}`).toString('base64')})`;
const fonts = `
@font-face { font-family: Display; font-weight: 200 800; src: ${font('bricolage-grotesque', 'bricolage-grotesque-latin-wght-normal.woff2')}; }
@font-face { font-family: Sans; font-weight: 100 900; src: ${font('inter', 'inter-latin-wght-normal.woff2')}; }`;

const esc = (s: string) =>
	s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const flask = `<svg viewBox="0 0 64 64" width="44" height="44"><mask id="m"><rect width="64" height="64" fill="#fff"/><rect x="24.5" y="44" width="6" height="6" rx="1.2"/><rect x="33.5" y="31" width="4" height="4" rx=".8"/></mask><path mask="url(#m)" d="M22.5 8 H41.5 V12.5 H38 V25 L51.5 49.5 Q54.5 55 48 55 H16 Q9.5 55 12.5 49.5 L26 25 V12.5 H22.5 Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>`;
const check = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;

function page(c: Card, w: number, h: number) {
	const size = c.title.length <= 18 ? 104 : c.title.length <= 34 ? 84 : 68;
	const card = c.rows.length
		? `<div class="card">${c.rows.map((r) => `<p>${check}<span>${esc(r)}</span></p>`).join('')}</div>`
		: '';
	return `<!doctype html><html><head><style>${fonts}
* { margin: 0; box-sizing: border-box; }
body { width: ${w}px; height: ${h}px; overflow: hidden; background: #2557d6; color: #fff; font-family: Sans; position: relative; }
.left { position: absolute; left: 72px; top: 60px; bottom: 60px; width: ${c.rows.length ? 560 : w - 144}px; display: flex; flex-direction: column; }
.logo { display: flex; align-items: center; gap: 10px; font: 800 32px Display; letter-spacing: -0.02em; }
.eyebrow { margin-top: auto; font-weight: 600; font-size: 26px; color: #dce6ff; }
h1 { margin-top: 14px; font: 800 ${size}px/0.95 Display; letter-spacing: -0.045em; }
.sub { margin-top: 22px; font-weight: 500; font-size: 28px; line-height: 1.3; color: #dce6ff; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.card { position: absolute; right: 0; top: 50%; transform: translateY(-50%); width: max-content; min-width: 510px; max-width: ${w - 680}px; padding: 34px 72px 34px 36px; border-radius: 18px 0 0 18px; background: #0d0e0d; }
.card p { display: flex; align-items: center; gap: 16px; font-size: 25px; line-height: 1.25; padding: 11px 0; color: #f2f2f2; }
.card svg { flex: none; }
</style></head><body><div class="left"><div class="logo">${flask}KubeLab</div><p class="eyebrow">${esc(c.eyebrow)}</p><h1>${esc(c.title)}</h1><p class="sub">${esc(c.sub)}</p></div>${card}</body></html>`;
}

const github: Card = {
	eyebrow: 'Open source · Apache 2.0',
	title: 'Break a cluster. Fix it.',
	sub: 'Linux, container and Kubernetes labs on a VM of your own, in the browser.',
	rows: [
		'Deployment web has 3 ready replicas',
		'Service web selects the app pods',
		'All checks pass'
	]
};

const jobs: [string, Card, number, number][] = [
	...Object.entries(cards(loadContent(process.env.CONTENT_DIR ?? '../../content'))).map(
		([name, c]) => [`static/og/${name}.png`, c, 1200, 630] as [string, Card, number, number]
	),
	['../../assets/social-preview.png', github, 1280, 640]
];

mkdirSync('static/og', { recursive: true });
const browser = await chromium.launch();
for (const [out, c, w, h] of jobs) {
	const p = await browser.newPage({ viewport: { width: w, height: h } });
	await p.setContent(page(c, w, h));
	await p.evaluate(() => document.fonts.ready);
	await p.screenshot({ path: out });
	await p.close();
	console.log(out);
}
await browser.close();
