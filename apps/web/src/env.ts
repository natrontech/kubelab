import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (v: string | undefined) => v || undefined;

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'Postgres connection string.' },
	ORIGIN: { description: 'Public base URL, e.g. http://localhost:5173.' },
	BETTER_AUTH_SECRET: { description: '32+ random characters. Signs sessions.' },

	SMTP_URL: {
		schema: (v) => v || 'smtp://127.0.0.1:51025',
		description: 'SMTP for outgoing mail. Mailpit locally, Resend SMTP in production.'
	},
	MAIL_FROM: { schema: (v) => v || 'KubeLab <hello@kubelab.ch>' },
	SUPPORT_ADDRESS: { schema: (v) => v || 'support@kubelab.ch' },

	GITHUB_CLIENT_ID: { schema: optional },
	GITHUB_CLIENT_SECRET: { schema: optional },
	GOOGLE_CLIENT_ID: { schema: optional },
	GOOGLE_CLIENT_SECRET: { schema: optional },
	ADMIN_EMAILS: {
		schema: (v) =>
			(v || '')
				.split(',')
				.map((s) => s.trim().toLowerCase())
				.filter(Boolean),
		description: 'Comma-separated emails that get the admin role on sign-up.'
	},

	LAB_GATEWAY_API: {
		schema: (v) => v || 'http://localhost:8081',
		description: 'Gateway internal API.'
	},
	LAB_GATEWAY_WS: {
		public: true,
		schema: (v) => v || 'ws://localhost:8081',
		description: 'Gateway URL browsers open terminals on.'
	},
	LAB_MAX_VMS: {
		schema: (v) => Number(v) || 10,
		description: 'VM cap, shared with the orchestrator. Admin pages show usage against it.'
	},
	LAB_INTERNAL_TOKEN: { description: 'Shared with the gateway for /internal calls.' },
	LAB_TERMINAL_SECRET: { description: 'Shared with the gateway to sign terminal tokens.' },

	STRIPE_SECRET_KEY: {
		schema: optional,
		description: 'Test mode key, or any value with stripe-mock.'
	},
	STRIPE_WEBHOOK_SECRET: { schema: optional },
	STRIPE_API_BASE: { schema: optional, description: 'http://localhost:12111 for stripe-mock.' },
	PRICING: {
		schema: (v) =>
			v
				? (JSON.parse(v) as Record<
						string,
						{ monthly?: number; yearly?: number; once?: number; currency: string }
					>)
				: {},
		description: 'Display prices per plan as JSON. Kept out of the repo until launch.'
	},

	ALTCHA_HMAC_KEY: {
		schema: optional,
		description:
			'Signs proof-of-work challenges on sign-up. Required in production; local dev skips the check when unset.'
	},
	RESEND_WEBHOOK_SECRET: {
		schema: optional,
		description: 'Signing secret (whsec_...) of the Resend webhook for inbound mail.'
	},
	RESEND_API_KEY: {
		schema: optional,
		description:
			'Resend API key with read access to received mail. Inbound webhooks carry no body.'
	},

	CONTENT_DIR: { schema: (v) => v || '../../content' },
	FEEDBACK_DIR: {
		schema: optional,
		description: 'Enables the feedback button and stores notes here.'
	},
	PUBLIC_PLAUSIBLE_DOMAIN: { public: true, schema: optional }
});
