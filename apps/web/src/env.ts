import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (v: string | undefined) => v || undefined;

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'Postgres connection string.' },
	ORIGIN: { description: 'Public base URL, e.g. http://localhost:5173.' },
	BETTER_AUTH_SECRET: { description: '32+ random characters. Signs sessions.' },
	NEWSLETTER_SECRET: {
		schema: (v) => {
			// A blank or short value would sign links with a key anyone can guess.
			if (!v || v.length < 32) throw new Error('needs at least 32 characters');
			return v;
		},
		description:
			'32+ random characters. Signs newsletter confirm and unsubscribe links. Rotating it breaks the unsubscribe links in mails already sent.'
	},

	SMTP_URL: {
		schema: (v) => v || 'smtp://127.0.0.1:51025',
		description: 'SMTP for outgoing mail when RESEND_API_KEY is unset: Mailpit locally.'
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
		description:
			'Comma-separated emails that get the admin role on sign-up and the workshop request alerts.'
	},
	STAFF_EMAIL_DOMAINS: {
		schema: (v) =>
			(v || '')
				.split(',')
				.map((s) => s.trim().toLowerCase().replace(/^@/, ''))
				.filter(Boolean),
		description:
			'Comma-separated email domains whose verified accounts get Pro without paying, like admins. Exact match: subdomains do not count.'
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
	LAB_HOUR_PRICE: {
		schema: (v) => {
			if (!v) return null;
			const p = JSON.parse(v) as Record<string, unknown>;
			const { currency, ...sizes } = p;
			if (
				typeof currency !== 'string' ||
				!Object.values(sizes).every((n) => typeof n === 'number')
			)
				throw new Error('LAB_HOUR_PRICE needs a currency and a number per size.');
			return { currency, sizes: sizes as Record<string, number> };
		},
		description:
			'Provider price of one VM hour per size, as JSON with a currency key. The admin overview shows a cost estimate only when set. Kept out of the repo.'
	},
	HCLOUD_READ_TOKEN: {
		schema: optional,
		description:
			'Read-only Hetzner API token of the platform project. /admin/finance reads prices and the platform servers with it.'
	},
	HCLOUD_ENDPOINT: {
		schema: (v) => v || 'https://api.hetzner.cloud/v1',
		description: 'Hetzner Cloud API, another URL for tests.'
	},
	HCLOUD_TYPES: {
		schema: optional,
		description:
			'Hetzner server type per lab size, shared with the orchestrator: small=cpx12,...'
	},
	HCLOUD_LOCATION: { schema: (v) => v || 'fsn1', description: 'Where learner VMs run.' },
	LAB_INTERNAL_TOKEN: { description: 'Shared with the gateway for /internal calls.' },
	LAB_TERMINAL_SECRET: { description: 'Shared with the gateway to sign terminal tokens.' },

	STRIPE_SECRET_KEY: {
		schema: optional,
		description: 'Test mode key, or any value with stripe-mock.'
	},
	STRIPE_WEBHOOK_SECRET: { schema: optional },
	STRIPE_API_BASE: { schema: optional, description: 'http://localhost:12111 for stripe-mock.' },
	STRIPE_MANAGED_PAYMENTS: {
		schema: (v) => v === 'true',
		description:
			'true once Managed Payments is set up in the Stripe account: Link sells as merchant of record and handles VAT.'
	},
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
			'Resend API key with full access: sends all mail over HTTPS and reads received mail (inbound webhooks carry no body). Unset: SMTP_URL.'
	},

	CONTENT_DIR: { schema: (v) => v || '../../content' },
	CONTENT_PACKS: {
		schema: optional,
		description: 'Private content packs: directories with a pack.yaml, comma-separated.'
	},
	FEEDBACK_DIR: {
		schema: optional,
		description: 'Enables the feedback button and stores notes here.'
	},
	PUBLIC_PLAUSIBLE_DOMAIN: { public: true, schema: optional }
});
