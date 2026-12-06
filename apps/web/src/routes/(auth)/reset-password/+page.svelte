<script lang="ts">
	import PasswordInput from '#lib/components/PasswordInput.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	const token = $derived(page.url.searchParams.get('token') ?? '');
	// Better Auth sends an expired or used link back here with ?error=INVALID_TOKEN.
	const failed = $derived(page.url.searchParams.has('error'));
	let password = $state('');
	let error = $state('');
	let busy = $state(false);
	// Disabled until hydrated: a click before that posts the form natively, and the route has no action (405).
	let ready = $state(false);
	onMount(() => (ready = true));
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		const { error: err } = await authClient.resetPassword({ newPassword: password, token });
		busy = false;
		if (err)
			error =
				noAnswerError(err) ?? (err.status === 429 ? m.auth_err_requests() : m.reset_err_expired());
		else goto(href('/login?reset=1'));
	}
</script>

<svelte:head><title>{m.reset_page_title()}</title></svelte:head>

<AuthShell title={m.reset_title()}>
	{#if failed}
		<p class="text-sm" role="alert">
			{m.auth_link_expired()}
			<a class="underline" href={href('/forgot-password')}>{m.reset_request_new()}</a>
		</p>
	{:else if !token}
		<p class="text-sm">
			{m.auth_link_incomplete()}
			<a class="underline" href={href('/forgot-password')}>{m.reset_request_new()}</a>
		</p>
	{:else}
		<form class="space-y-4" method="POST" onsubmit={submit}>
			<div>
				<label class="label" for="password">{m.reset_password()}</label>
				<PasswordInput
					id="password"
					autocomplete="new-password"
					minlength={10}
					maxlength={128}
					required
					bind:value={password}
				/>
			</div>
			{#if error}<p class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
					{error}
				</p>{/if}
			<button class="btn-primary w-full" disabled={busy || !ready} aria-busy={busy}>
				{busy ? m.reset_saving() : m.reset_submit()}
			</button>
		</form>
	{/if}
</AuthShell>
