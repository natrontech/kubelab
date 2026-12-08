<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { MailCheck } from '@lucide/svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, authError, noAnswerError } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { safeNext, withNext } from '#lib/next.ts';
	import { mark } from '#lib/goals.ts';
	import { onMount } from 'svelte';

	let { data } = $props();
	// Sign-up passes the address in a cookie; the login page in sessionStorage.
	let email = $state('');
	onMount(() => (email = data.email || sessionStorage.getItem('kl_check') || ''));
	const isLink = $derived(page.url.searchParams.has('link'));
	// Where the first mail was going: a workshop, a plan's checkout. A resend goes there too.
	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let sent = $state(false);
	let error = $state('');
	let otp = $state('');
	let busy = $state(false);

	async function resend() {
		error = '';
		const { error: err } = isLink
			? await authClient.signIn.magicLink({
					email,
					callbackURL: next,
					errorCallbackURL: href('/login')
				})
			: await authClient.sendVerificationEmail({
					email,
					callbackURL: mark(next, 'welcome', 'email')
				});
		if (err) error = noAnswerError(err) ?? authError(err);
		else sent = true;
	}

	// The code in the sign-up mail is a sign-in code: it confirms the address and signs in here.
	async function confirm(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		const { error: err } = await authClient.signIn.emailOtp({ email, otp });
		busy = false;
		if (!err) return goto(mark(next, 'welcome', 'email'), { refreshAll: true });
		error =
			noAnswerError(err) ??
			(codeOf(err) === 'BANNED_USER'
				? m.auth_err_banned()
				: codeOf(err) === 'TOO_MANY_CODES'
					? m.login_err_codes_hour()
					: err.status === 429
						? m.login_err_attempts_minute()
						: codeOf(err) === 'TOO_MANY_ATTEMPTS'
							? m.login_err_wrong_codes()
							: m.login_err_code());
	}
</script>

<svelte:head><title>{m.check_email_page_title()}</title></svelte:head>

<AuthShell
	title={m.check_email_title()}
	subtitle={isLink ? m.check_email_link_on_way() : m.check_email_type_code()}
>
	<div class="flex gap-4 card p-5">
		<MailCheck class="size-6 shrink-0 text-accent-600" />
		<p class="text-sm leading-6">
			{isLink ? m.check_email_sent_before() : m.check_email_sent_code_before()}
			<strong class="break-all">
				{email || m.check_email_inbox()}
			</strong>{m.check_email_sent_after()}
			{#if !isLink}{m.check_email_browser()}{/if}
		</p>
	</div>
	{#if !isLink && email}
		<form class="mt-6 space-y-4" onsubmit={confirm}>
			<div>
				<label class="label" for="otp">{m.login_code_label()}</label>
				<input
					class="field font-mono tracking-widest"
					id="otp"
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
					required
					aria-describedby={error ? 'check-error' : undefined}
					bind:value={otp}
				/>
			</div>
			<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
				{busy ? m.login_signing_in() : m.check_email_confirm()}
			</button>
		</form>
	{/if}
	{#if error}<p
			id="check-error"
			class="mt-4 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
			role="alert"
		>
			{error}
		</p>{/if}
	<!-- The resend button turns into "Sent again" and loses focus: say so. -->
	<div class="mt-6 flex items-center justify-between text-sm" aria-live="polite">
		<a class="text-muted underline" href={href(withNext('/login', next))}>
			{m.auth_back()}
		</a>
		{#if email}
			<button
				class="font-medium text-accent-600 disabled:text-muted"
				disabled={sent}
				onclick={resend}
			>
				{sent ? m.check_email_resent() : m.auth_resend()}
			</button>
		{/if}
	</div>
	<!-- The same line for every address: a confirmed one gets no sign-up mail, an unknown one
	     no sign-in link, and the page must not tell which. -->
	<p class="mt-6 text-sm text-muted">
		{#if isLink}
			{m.check_email_unknown()}
			<a class="underline" href={href(withNext('/signup', next))}>{m.login_create()}</a>.
		{:else}
			{m.check_email_known()}
			<a class="underline" href={href(withNext('/login', next))}>{m.check_email_sign_in()}</a>.
		{/if}
	</p>
</AuthShell>
