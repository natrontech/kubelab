<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	const token = $derived(page.url.searchParams.get('token') ?? '');
	let password = $state('');
	let error = $state('');
	let busy = $state(false);
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		const { error: err } = await authClient.resetPassword({ newPassword: password, token });
		busy = false;
		if (err) error = noAnswerError(err) ?? m.reset_err_expired();
		else goto(href('/login'));
	}
</script>

<svelte:head><title>{m.reset_page_title()}</title></svelte:head>

<AuthShell title={m.reset_title()}>
	{#if !token}
		<p class="text-sm">
			{m.auth_link_incomplete()}
			<a class="underline" href={href('/forgot-password')}>{m.reset_request_new()}</a>
		</p>
	{:else}
		<form class="space-y-4" method="POST" onsubmit={submit}>
			<div>
				<label class="label" for="password">{m.reset_password()}</label>
				<input
					class="field"
					id="password"
					type="password"
					autocomplete="new-password"
					minlength="10"
					required
					bind:value={password}
				/>
			</div>
			{#if error}<p class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
					{error}
				</p>{/if}
			<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
				{busy ? m.reset_saving() : m.reset_submit()}
			</button>
		</form>
	{/if}
</AuthShell>
