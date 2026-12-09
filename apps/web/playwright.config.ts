import { defineConfig } from '@playwright/test';

// E2E_PORT lets a second checkout test its own server; ORIGIN must match it.
const port = process.env.E2E_PORT ?? '5173';

// Runs against the dev server (`make e2e` exports the local stack's env).
// Needs Postgres and Mailpit (`make up`) and the demo seed.
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	timeout: 120_000,
	use: {
		baseURL: `http://localhost:${port}`,
		trace: 'retain-on-failure',
		// Specs open exercises directly: the concept cards a new chapter starts with count as
		// read. e2e/concepts.e2e.ts clears this to test them.
		storageState: {
			cookies: [
				{
					name: 'concepts',
					// The selfStudy chapters in src/lib/slides/decks.ts, URL-encoded like cookies.set does.
					value: encodeURIComponent(
						['introduction', 'first-steps', 'deploy-and-scale', 'networking']
							.map((m) => `kubernetes-basics/${m}`)
							.join(' ')
					),
					domain: 'localhost',
					path: '/app',
					expires: -1,
					httpOnly: true,
					secure: false,
					sameSite: 'Lax'
				}
			],
			origins: []
		},
		// Better Auth limits sign-ins per client address, and every worker connects from
		// 127.0.0.1. The app takes the address from loopback's X-Forwarded-For
		// (client-ip.ts), so each worker gets its own.
		extraHTTPHeaders: {
			'x-forwarded-for': `10.250.0.${Number(process.env.TEST_WORKER_INDEX ?? 0) + 1}`
		}
	},
	webServer: {
		// E2E_BUILD runs the production build (`pnpm build` first): dev skips checks like the
		// form origin check. A second server next to `make dev` needs Vite's lock bypassed.
		command: process.env.E2E_BUILD
			? `PORT=${port} HOST=127.0.0.1 node build`
			: `pnpm exec vite dev --host 127.0.0.1 --port ${port} --strictPort${process.env.E2E_PORT ? ' --bypass-lock' : ''}`,
		url: `http://localhost:${port}/healthz`,
		// A build run must not reuse a running dev server.
		reuseExistingServer: !process.env.CI && !process.env.E2E_BUILD,
		timeout: 120_000
	}
});
