<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';

	let { data, form } = $props();
	let busy = $state(false);
	onMount(() => {
		if (data.captcha) import('altcha');
	});
</script>

<svelte:head><title>Create your account · KubeLab</title></svelte:head>

<AuthShell title="Start learning for free" subtitle="10 lab hours every month. No credit card.">
	<SocialButtons providers={data.providers} next="/app" />
	<form
		method="POST"
		class="space-y-4"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}
	>
		<div>
			<label class="label" for="name">Name</label>
			<input
				class="field"
				id="name"
				name="name"
				autocomplete="name"
				required
				value={form?.name ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="email">Work or personal email</label>
			<input
				class="field"
				id="email"
				name="email"
				type="email"
				autocomplete="email"
				required
				value={form?.email ?? ''}
			/>
		</div>
		<div>
			<label class="label" for="password">Password</label>
			<input
				class="field"
				id="password"
				name="password"
				type="password"
				autocomplete="new-password"
				minlength="10"
				required
				aria-describedby="pw-help"
			/>
			<p id="pw-help" class="mt-1.5 text-xs text-muted">At least 10 characters.</p>
		</div>
		<label class="flex items-start gap-2.5 text-sm text-muted">
			<input
				type="checkbox"
				name="terms"
				required
				class="mt-0.5 size-4 rounded border-line accent-accent-600"
			/>
			<span>
				I accept the <a class="text-fg underline" href="/legal/terms">terms</a> and the
				<a class="text-fg underline" href="/legal/privacy">privacy policy</a>.
			</span>
		</label>
		{#if data.captcha}<altcha-widget
				challengeurl="/api/altcha"
				auto="onload"
				hidefooter
				hidelogo
				style="--altcha-max-width:100%"
			></altcha-widget>{/if}
		{#if form?.error}<p
				class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
				role="alert"
			>
				{form.error}
			</p>{/if}
		<button class="btn-primary w-full" disabled={busy}>
			{busy ? 'Creating your account' : 'Create free account'}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		Already have an account? <a class="font-medium text-fg underline" href="/login">Sign in</a>
	</p>
</AuthShell>
