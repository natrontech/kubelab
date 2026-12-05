import type { Reroute } from '@sveltejs/kit/hooks';
import { germanRoute } from '#lib/i18n.ts';

// /de/courses renders the /courses route; Paraglide reads the language from the URL.
export const reroute: Reroute = ({ url }) => germanRoute(url.pathname);
