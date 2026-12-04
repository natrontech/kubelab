<script lang="ts">
	import { page } from '$app/state';
	import { MailCheck } from '@lucide/svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient } from '#lib/auth-client.ts';

	import { onMount } from 'svelte';

	let { data } = $props();
	// Sign-up passes the address in a cookie; the login page in sessionStorage.
	let email = $state('');
	onMount(() => (email = data.email || sessionStorage.getItem('kl_check') || ''));
	const isLink = $derived(page.url.searchParams.has('link'));
	let sent = $state(false);

	async function resend() {
		if (isLink) await authClient.signIn.magicLink({ email, callbackURL: '/app' });
		else await authClient.sendVerificationEmail({ email, callbackURL: '/app' });
		sent = true;
	}
</script>

<svelte:head><title>Check your email · KubeLab</title></svelte:head>

<AuthShell
	title="Check your email"
	subtitle={isLink ? 'Your sign-in link is on its way.' : 'One click and your first lab is ready.'}
>
	<div class="flex gap-4 card p-5">
		<MailCheck class="size-6 shrink-0 text-accent-600" />
		<p class="text-sm leading-6">
			We sent a link to <strong class="break-all">{email || 'your inbox'}</strong>. It can take a
			minute. Check your spam folder if nothing arrives.
		</p>
	</div>
	<div class="mt-6 flex items-center justify-between text-sm">
		<a class="text-muted underline" href="/login">Back to sign in</a>
		{#if email}
			<button
				class="font-medium text-accent-600 disabled:text-muted"
				disabled={sent}
				onclick={resend}
			>
				{sent ? 'Sent again' : 'Send it again'}
			</button>
		{/if}
	</div>
</AuthShell>
