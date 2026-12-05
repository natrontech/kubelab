import { ORIGIN } from '$app/env/private';
import { captchaEnabled } from '#lib/server/altcha.ts';

// Canonical and og:url use the configured origin, never the request's Host header.
export const load = () => ({ origin: new URL(ORIGIN).origin, captcha: captchaEnabled });
