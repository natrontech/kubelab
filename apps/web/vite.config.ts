import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { paraglideVitePlugin } from '@inlang/paraglide-js';

export default defineConfig({
	plugins: [
		// Messages compile to src/lib/paraglide. The URL alone picks the language (ADR 0013).
		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			strategy: ['url', 'baseLocale']
		}),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// hooks.server.ts runs SvelteKit's origin check itself, so that RFC 8058 one-click
			// unsubscribe can skip it (src/lib/server/csrf.ts). Remote function calls under
			// /_app/remote keep SvelteKit's own check; remote form posts go through ours.
			csrf: { trustedOrigins: ['*'] },
			// Lessons and the changelog are Markdown rendered with {@html}. Only the
			// app's own scripts and Plausible run, whatever that Markdown holds.
			csp: {
				mode: 'auto',
				directives: {
					'script-src': ['self', 'https://plausible.io'],
					// Altcha solves its challenge in workers from blob: and data: URLs.
					'worker-src': ['self', 'blob:', 'data:'],
					'object-src': ['none'],
					'base-uri': ['self']
				}
			}
		})
	],
	// altcha-lib's SvelteKit helper imports @sveltejs/kit, a build-time package:
	// bundle it so the production image needs no devDependencies.
	ssr: { noExternal: ['altcha-lib'] },
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
