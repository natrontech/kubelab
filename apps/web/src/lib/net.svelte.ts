// Client network helpers: the browser's online state, and a fetch that never throws.
import { m } from '#lib/paraglide/messages.js';

export const net = $state({ online: true });
if (typeof window !== 'undefined') {
	net.online = navigator.onLine;
	addEventListener('online', () => (net.online = true));
	addEventListener('offline', () => (net.online = false));
}

/** What to tell people when a request got no answer at all, in the page's language. */
export const noAnswer = () => (navigator.onLine ? m.net_no_answer() : m.net_offline());

/**
 * fetch with a timeout. A dropped network or a timeout comes back as `ok: false`,
 * `status: 0` with a message, so callers can always reset their busy state.
 */
export async function request(
	url: string,
	{ json, timeout = 15_000, ...init }: RequestInit & { json?: unknown; timeout?: number } = {}
) {
	try {
		const r = await fetch(url, {
			...init,
			headers: json === undefined ? init.headers : { 'content-type': 'application/json' },
			body: json === undefined ? init.body : JSON.stringify(json),
			signal: AbortSignal.timeout(timeout)
		});
		const data = await r.json().catch(() => ({}));
		const message: string = data.message ?? 'Something went wrong. Try again.';
		return { ok: r.ok, status: r.status, data, message };
	} catch {
		return { ok: false, status: 0, data: {}, message: noAnswer() };
	}
}
