import { marked } from 'marked';

// A code block that scrolls sideways needs keyboard focus (WCAG 2.1.1). Inline code up to
// 24 characters gets class nowrap (layout.css): it fits a 320 px phone, and a name like
// my-blog must not break at its hyphen. Longer commands and URLs still wrap.
// Links to other sites (the Kubernetes docs) open in a new tab, so the lab stays open.
// Screen readers hear that they do.
export const md = (s: string) =>
	(marked.parse(s, { async: false, gfm: true }) as string)
		.replaceAll('<pre>', '<pre tabindex="0">')
		.replace(/(?<!<pre[^>]*>)<code>([^<]{1,24})<\/code>/g, '<code class="nowrap">$1</code>')
		.replace(
			/<a href="(https?:\/\/[^"]+)"([^>]*)>([\s\S]*?)<\/a>/g,
			'<a href="$1"$2 target="_blank" rel="noopener">$3<span class="sr-only"> (opens in a new tab)</span></a>'
		);
