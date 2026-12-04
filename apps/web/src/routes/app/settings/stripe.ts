// Browser side: ask the server for a Stripe URL and go there.
// Returns an error message to show, or nothing when the page is leaving.
export async function toStripe(
	path: '/api/billing/checkout' | '/api/billing/portal',
	body: object
) {
	try {
		const r = await fetch(path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const b = await r.json().catch(() => ({}));
		if (r.ok && b.url) {
			location.href = b.url;
			return null;
		}
		return (
			(b.message as string) ||
			'Stripe did not open. Try again or write to support@kubelab.ch.'
		);
	} catch {
		return 'Stripe did not open. Check your connection and try again.';
	}
}
