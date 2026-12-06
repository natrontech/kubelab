// Plausible custom events for the sign-up funnel (kubelab-ops growth/FUNNEL.md).
// Plausible sets no cookies. Props hold a method or a plan, never anything personal.
type Props = Record<string, string>;

/** Pages whose links carry a token in the query stay off Plausible, in both languages. */
export const tracked = (path: string) =>
	!/^(\/de)?\/(newsletter\/.|mail\/unsubscribe|confirm-email|sign-in-link|reset-password)/.test(
		path
	);
type Plausible = ((name: string, opts?: { props: Props }) => void) & { q?: unknown[][] };

export function goal(name: string, props?: Props) {
	// No Plausible script (dev, e2e): nothing to count.
	if (!document.querySelector('script[data-domain]')) return;
	const w = window as unknown as { plausible?: Plausible };
	// The script loads deferred and replays calls queued in plausible.q before it.
	w.plausible ??= Object.assign((...a: unknown[]) => void (w.plausible!.q ??= []).push(a), {});
	w.plausible(name, props && { props });
}

/** Adds a funnel marker to a same-site path for the page after a redirect. */
export const mark = (path: string, key: string, value: string) =>
	`${path}${path.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(value)}`;

/**
 * Goals that markers in a URL stand for, and the URL without them, so a reload
 * does not count twice. Markers: welcome=email|social after a confirmed sign-up,
 * plan=<id> next to checkout=done after Stripe Checkout (plan=hours: an hour pack).
 */
export function urlGoals(url: URL) {
	const goals: [string, Props][] = [];
	const welcome = url.searchParams.get('welcome');
	const method = welcome === 'social' ? 'social' : 'email';
	// The sign-up form counts its own submit; a provider sign-up has no form.
	if (welcome === 'social') goals.push(['Sign up', { method }]);
	if (welcome) goals.push(['Email verified', { method }]);
	const plan = url.searchParams.get('checkout') === 'done' ? url.searchParams.get('plan') : null;
	if (plan) goals.push(plan === 'hours' ? ['Buy hours', {}] : ['Upgrade', { plan }]);
	if (!goals.length) return { goals, clean: null };
	const clean = new URL(url);
	clean.searchParams.delete('welcome');
	if (plan) clean.searchParams.delete('plan');
	return { goals, clean };
}
