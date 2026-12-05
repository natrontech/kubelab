import { ORIGIN } from '$app/env/private';

// Canonical and og:url use the configured origin, never the request's Host header.
export const load = () => ({ origin: new URL(ORIGIN).origin });
