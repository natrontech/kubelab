import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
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
