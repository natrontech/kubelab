<script lang="ts">
	import { page } from '$app/state';
	import { MailCheck } from '@lucide/svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, authError, noAnswerError } from '#lib/auth-client.ts';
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
</script>

<svelte:head><title>{m.check_email_page_title()}</title></svelte:head>

<AuthShell
	title={m.check_email_title()}
	subtitle={isLink ? m.check_email_link_on_way() : m.auth_one_click()}
>
	<div class="flex gap-4 card p-5">
		<MailCheck class="size-6 shrink-0 text-accent-600" />
		<p class="text-sm leading-6">
			{m.check_email_sent_before()}
			<strong class="break-all">
				{email || m.check_email_inbox()}
			</strong>{m.check_email_sent_after()}
			{#if !isLink}{m.check_email_browser()}{/if}
		</p>
	</div>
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
	<!-- The same line for every address: a confirmed one gets no mail, and the page must not tell. -->
	{#if !isLink}<p class="mt-6 text-sm text-muted">
			{m.check_email_known()}
			<a class="underline" href={href(withNext('/login', next))}>{m.check_email_sign_in()}</a>
			{m.check_email_or()}
			<a class="underline" href={href('/forgot-password')}>{m.check_email_reset()}</a>.
		</p>{/if}
	{#if error}<p class="mt-4 rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
			{error}
		</p>{/if}
</AuthShell>
