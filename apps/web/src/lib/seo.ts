// Schema.org objects for <Seo ld={[...]}>. Search engines read them as JSON-LD.
export type Ld = Record<string, unknown>;

export const org = (origin: string): Ld => ({
	'@type': 'Organization',
	'@id': `${origin}/#org`,
	name: 'Natron Tech AG',
	url: 'https://natron.ch',
	address: { '@type': 'PostalAddress', addressLocality: 'Bern', addressCountry: 'CH' }
});

/** Pairs of [name, path], from the top. */
export const breadcrumbs = (origin: string, items: [string, string][]): Ld => ({
	'@type': 'BreadcrumbList',
	itemListElement: items.map(([name, path], i) => ({
		'@type': 'ListItem',
		position: i + 1,
		name,
		item: origin + path
	}))
});

export const faqPage = (faq: [string, string][]): Ld => ({
	'@type': 'FAQPage',
	mainEntity: faq.map(([q, a]) => ({
		'@type': 'Question',
		name: q,
		acceptedAnswer: { '@type': 'Answer', text: a }
	}))
});

/** One script tag. `<` is escaped, so no string in the data can close the tag. */
export const ldScript = (ld: Ld[]) =>
	`<script type="application/ld+json">${JSON.stringify({
		'@context': 'https://schema.org',
		'@graph': ld
	}).replace(/</g, '\\u003c')}</script>`;

/** Plain text of the first paragraph of Markdown, cut at a word near `max`. */
export function firstParagraph(src: string, max = 160) {
	const p = (src.trim().split(/\n\s*\n/)[0] ?? '')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/[`*_#>]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (p.length <= max) return p;
	return p.slice(0, p.lastIndexOf(' ', max - 1)).replace(/[,.;:]$/, '') + '…';
}
