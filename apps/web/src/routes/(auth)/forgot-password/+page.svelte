<script lang="ts">
	import { onMount } from 'svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, authError, noAnswerError } from '#lib/auth-client.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	let email = $state('');
	let done = $state(false);
	let busy = $state(false);
	// Disabled until hydrated: a click before that posts the form natively, and the route has no action (405).
	let ready = $state(false);
	onMount(() => (ready = true));
	let error = $state('');
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		const { error: err } = await authClient.requestPasswordReset({
			email,
			redirectTo: href('/reset-password')
		});
		busy = false;
		if (err) error = noAnswerError(err) ?? authError(err);
		else done = true;
	}
</script>

<svelte:head><title>{m.forgot_page_title()}</title></svelte:head>

<AuthShell title={m.forgot_title()} subtitle={m.forgot_subtitle()}>
	{#if done}
		<!-- The form and its focused button disappear: keep keyboard focus here, so it is read out. -->
		<p class="card p-5 text-sm leading-6" tabindex="-1" {@attach (el) => el.focus()}>
			{m.forgot_sent_before()} <strong>{email}</strong>{m.forgot_sent_after()}
		</p>
	{:else}
		<form class="space-y-4" method="POST" onsubmit={submit}>
			<div>
				<label class="label" for="email">{m.auth_email()}</label>
				<input
					class="field"
					id="email"
					type="email"
					autocomplete="email"
					required
					bind:value={email}
				/>
			</div>
			{#if error}<p class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
					{error}
				</p>{/if}
			<button class="btn-primary w-full" disabled={busy || !ready}>{m.forgot_submit()}</button>
		</form>
	{/if}
	<p class="mt-6 text-center text-sm">
		<a class="text-muted underline" href={href('/login')}>{m.auth_back()}</a>
	</p>
</AuthShell>
