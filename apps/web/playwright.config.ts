import { defineConfig } from '@playwright/test';

// Runs against the dev server (`make e2e` exports the local stack's env).
// Needs Postgres and Mailpit (`make up`) and the demo seed.
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	timeout: 120_000,
	use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure' },
	webServer: {
		command: 'pnpm exec vite dev --host 127.0.0.1 --port 5173 --strictPort',
		url: 'http://localhost:5173/healthz',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	}
});
