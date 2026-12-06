<script lang="ts">
	import { page } from '$app/state';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	// Mail scanners open links but do not press buttons: the token is used only on a click.
	const token = $derived(page.url.searchParams.get('token') ?? '');
	const callbackURL = $derived(page.url.searchParams.get('callbackURL') ?? '/app');
	// Set by hooks.server.ts when the link failed.
	const failed = $derived(page.url.searchParams.has('error'));
</script>

<svelte:head><title>{m.confirm_email_page_title()}</title></svelte:head>

<AuthShell title={m.confirm_email_title()} subtitle={m.auth_one_click()}>
	{#if failed}
		<p class="text-sm" role="alert">
			{m.auth_link_expired()}
			<a class="underline" href={href('/signup')}>{m.confirm_email_new_link()}</a>
		</p>
	{:else if !token}
		<p class="text-sm">
			{m.auth_link_incomplete()}
			<a class="underline" href={href('/signup')}>{m.confirm_email_new_link()}</a>
		</p>
	{:else}
		<form method="GET" action="/api/auth/verify-email" data-sveltekit-reload>
			<input type="hidden" name="token" value={token} />
			<input type="hidden" name="callbackURL" value={callbackURL} />
			<button class="btn-primary w-full">{m.confirm_email_button()}</button>
		</form>
	{/if}
</AuthShell>
