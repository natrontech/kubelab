<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	const token = $derived(page.url.searchParams.get('token') ?? '');
	let password = $state('');
	let error = $state('');
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const { error: err } = await authClient.resetPassword({ newPassword: password, token });
		if (err)
			error = noAnswerError(err) ?? 'The link expired or was already used. Request a new one.';
		else goto('/login');
	}
</script>

<svelte:head><title>Choose a new password · KubeLab</title></svelte:head>

<AuthShell title="Choose a new password">
	{#if !token}
		<p class="text-sm">
			This link is incomplete. <a class="underline" href="/forgot-password">Request a new one.</a>
		</p>
	{:else}
		<form class="space-y-4" method="POST" onsubmit={submit}>
			<div>
				<label class="label" for="password">New password</label>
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
			<button class="btn-primary w-full">Save password</button>
		</form>
	{/if}
</AuthShell>
