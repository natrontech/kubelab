import { createAuthClient } from 'better-auth/svelte';
import { magicLinkClient, emailOTPClient, twoFactorClient } from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';
import { noAnswer } from '#lib/net.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

// A dropped network or a hung server comes back as a 503 error instead of a thrown
// "Failed to fetch", so every form resets its busy state and can say what happened.
async function softFetch(input: RequestInfo | URL, init?: RequestInit) {
	const timeout = AbortSignal.timeout(15_000);
	try {
		return await fetch(input, {
			...init,
			signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
		});
	} catch {
		return Response.json({ code: 'NO_ANSWER', message: noAnswer() }, { status: 503 });
	}
}

/** The message to show when a call got no answer at all, else undefined. */
export const noAnswerError = (err: { code?: string; message?: string } | null | undefined) =>
	err?.code === 'NO_ANSWER' ? err.message : undefined;

/** A failed call's message in the page's language. Better Auth's own messages are English. */
export const authError = (err: { status?: number }) =>
	err.status === 429 ? m.auth_err_requests() : m.auth_err_generic();

export const authClient = createAuthClient({
	fetchOptions: { customFetchImpl: softFetch },
	plugins: [magicLinkClient(), emailOTPClient(), twoFactorClient(), passkeyClient()]
});
