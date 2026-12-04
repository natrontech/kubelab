<script lang="ts">
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient } from '#lib/auth-client.ts';
	let email = $state('');
	let done = $state(false);
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		await authClient.requestPasswordReset({ email, redirectTo: '/reset-password' });
		done = true;
	}
</script>

<svelte:head><title>Reset your password · KubeLab</title></svelte:head>

<AuthShell title="Reset your password" subtitle="We email you a link to choose a new one.">
	{#if done}
		<p class="card p-5 text-sm leading-6">
			If an account exists for <strong>{email}</strong>, the link is on its way. It expires in one
			hour.
		</p>
	{:else}
		<form class="space-y-4" method="POST" onsubmit={submit}>
			<div>
				<label class="label" for="email">Email</label>
				<input
					class="field"
					id="email"
					type="email"
					autocomplete="email"
					required
					bind:value={email}
				/>
			</div>
			<button class="btn-primary w-full">Send reset link</button>
		</form>
	{/if}
	<p class="mt-6 text-center text-sm">
		<a class="text-muted underline" href="/login">Back to sign in</a>
	</p>
</AuthShell>
