<script lang="ts">
	import { page } from '$app/state';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	// Mail scanners open links but do not press buttons: the token is used only on a click.
	// The button sends the parameters of the mail's link unchanged to Better Auth.
	const params = $derived([...page.url.searchParams]);
	const token = $derived(page.url.searchParams.get('token'));
</script>

<svelte:head><title>{m.sign_in_link_page_title()}</title></svelte:head>

<AuthShell title={m.mail_link_title()} subtitle={m.auth_one_click()}>
	{#if !token}
		<p class="text-sm">
			{m.auth_link_incomplete()}
			<a class="underline" href={href('/login')}>{m.sign_in_link_new()}</a>
		</p>
	{:else}
		<form method="GET" action="/api/auth/magic-link/verify" data-sveltekit-reload>
			{#each params as [name, value] (name)}<input type="hidden" {name} {value} />{/each}
			<button class="btn-primary w-full">{m.auth_sign_in()}</button>
		</form>
	{/if}
</AuthShell>
