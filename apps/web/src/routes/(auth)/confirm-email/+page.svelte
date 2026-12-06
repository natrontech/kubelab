<script lang="ts">
	import { page } from '$app/state';
	import AuthShell from '#lib/components/AuthShell.svelte';
	// Mail scanners open links but do not press buttons: the token is used only on a click.
	const token = $derived(page.url.searchParams.get('token') ?? '');
	const callbackURL = $derived(page.url.searchParams.get('callbackURL') ?? '/app');
</script>

<svelte:head><title>Confirm your email · KubeLab</title></svelte:head>

<AuthShell title="Confirm your email" subtitle="One click and your first lab is ready.">
	{#if !token}
		<p class="text-sm">
			This link is incomplete. <a class="underline" href="/login">Sign in to get a new one.</a>
		</p>
	{:else}
		<form method="GET" action="/api/auth/verify-email" data-sveltekit-reload>
			<input type="hidden" name="token" value={token} />
			<input type="hidden" name="callbackURL" value={callbackURL} />
			<button class="btn-primary w-full">Confirm email</button>
		</form>
	{/if}
</AuthShell>
