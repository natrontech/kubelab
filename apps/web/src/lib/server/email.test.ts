import { expect, test } from 'vitest';
import { layout } from './email.ts';

// Mailpit's HTML check: Outlook, Yahoo, ProtonMail and others drop styles on <body>, Outlook
// ignores max-width, and Outlook and Samsung ignore white-space. The look must not hang on them.
test('the mail layout keeps its look where clients strip body styles', () => {
	const html = layout('Title', 'One\nline', { label: 'Go', url: 'https://x.test' });
	const wrapper = html.match(/<body[^>]*>\s*<div style="([^"]*)"/)?.[1] ?? '';
	expect(wrapper).toContain('background:#f6f7f9');
	expect(wrapper).toContain('font-family:');
	expect(html).toContain('<!--[if mso]><table role="presentation" width="520" align="center"');
	expect(html).toContain('One<br>line');
	expect(html).not.toContain('white-space');
});

// Outlook on Windows drops padding on inline elements, so a padded <a> alone shrinks to its text.
test('the mail button pads a table cell for Outlook', () => {
	const html = layout('Title', 'Body', { label: 'Go', url: 'https://x.test' });
	const cell = html.match(/<td [^>]*style="([^"]*)"><a href="https:\/\/x.test"/)?.[1] ?? '';
	expect(cell).toContain('background:#0f172a');
	expect(cell).toContain('mso-padding-alt:12px 20px');
});
