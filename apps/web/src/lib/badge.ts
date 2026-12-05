// The certificate badge for a README or a website: a flat two-part SVG like shields.io.
// "completed", never "verified": checks run in the learner's own VM (CLAUDE.md).

/** The short certificate ID printed on the certificate: KL-1A2B-3C4D. */
export const certShort = (id: string) => `KL-${id.slice(0, 4)}-${id.slice(4, 8)}`.toUpperCase();

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ponytail: an average Verdana 11px advance per character. textLength stretches or
// squeezes the glyphs to the computed width, so a wrong guess only changes spacing.
const width = (s: string) => Math.round(s.length * 6.6) + 12;

// The KubeLab flask, without its bubbles, in a 14px box.
const flask =
	'<path transform="translate(6 3) scale(.22)" fill="#fff" d="M22.5 8H41.5V12.5H38V25L51.5 49.5Q54.5 55 48 55H16Q9.5 55 12.5 49.5L26 25V12.5H22.5Z"/>';

export function badgeSvg(course: string, revoked: boolean) {
	const label = 'KubeLab';
	const message = revoked ? 'revoked' : `${course} completed`;
	const color = revoked ? '#8a8a85' : '#2557d6';
	const lw = width(label) + 16; // room for the flask
	const mw = width(message);
	const w = lw + mw;
	const title = esc(`${label}: ${message}`);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${title}"><title>${title}</title><linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath><g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#121211"/><rect x="${lw}" width="${mw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g>${flask}<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11"><text x="${16 + (lw - 16) / 2}" y="14" textLength="${lw - 16 - 12}">${esc(label)}</text><text x="${lw + mw / 2}" y="14" textLength="${mw - 12}">${esc(message)}</text></g></svg>`;
}
