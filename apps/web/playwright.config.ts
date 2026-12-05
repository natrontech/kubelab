import { defineConfig } from '@playwright/test';

// E2E_PORT lets a second checkout test its own server; ORIGIN must match it.
const port = process.env.E2E_PORT ?? '5173';

// Runs against the dev server (`make e2e` exports the local stack's env).
// Needs Postgres and Mailpit (`make up`) and the demo seed.
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	timeout: 120_000,
	use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
	webServer: {
		// A second server next to `make dev` needs Vite's lock bypassed.
		command: `pnpm exec vite dev --host 127.0.0.1 --port ${port} --strictPort${process.env.E2E_PORT ? ' --bypass-lock' : ''}`,
		url: `http://localhost:${port}/healthz`,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	}
});
