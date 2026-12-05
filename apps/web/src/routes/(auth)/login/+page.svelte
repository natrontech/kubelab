<script lang="ts">
	import { safeNext } from '#lib/next.ts';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';
	import { authClient } from '#lib/auth-client.ts';

	let { data } = $props();
	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let email = $state('');
	let password = $state('');
	let mode = $state<'password' | 'link'>('password');
	let busy = $state(false);
	let error = $state('');
	let unverified = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		unverified = false;
		if (mode === 'link') {
			await authClient.signIn.magicLink({ email, callbackURL: next });
			busy = false;
			sessionStorage.setItem('kl_check', email);
			return goto('/check-email?link=1');
		}
		// No callbackURL: Better Auth would add a full-page redirect that races goto.
		const { error: err } = await authClient.signIn.email({ email, password });
		busy = false;
		if (!err) return goto(next, { invalidateAll: true });
		unverified = err.status === 403;
		error = unverified
			? 'Confirm your email first. We can send the link again.'
			: err.status === 429
				? 'Too many attempts. Wait 10 seconds and try again.'
				: 'Email or password is wrong.';
	}

	async function resend() {
		await authClient.sendVerificationEmail({ email, callbackURL: '/app' });
		sessionStorage.setItem('kl_check', email);
		goto('/check-email');
	}
</script>

<svelte:head><title>Sign in · KubeLab</title></svelte:head>

<AuthShell title="Welcome back" subtitle="Sign in to continue where you left off.">
	<SocialButtons providers={data.providers} {next} />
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
		{#if mode === 'password'}
			<div>
				<div class="flex items-baseline justify-between">
					<label class="label" for="password">Password</label>
					<a class="text-xs text-muted underline" href="/forgot-password">Forgot it?</a>
				</div>
				<input
					class="field"
					id="password"
					type="password"
					autocomplete="current-password"
					required
					bind:value={password}
				/>
			</div>
		{/if}
		{#if error}
			<div class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
				{error}
				{#if unverified}<button type="button" class="ml-1 font-medium underline" onclick={resend}>
						Send it again
					</button>{/if}
			</div>
		{/if}
		<button class="btn-primary w-full" disabled={busy}>
			{mode === 'link'
				? busy
					? 'Sending link'
					: 'Email me a sign-in link'
				: busy
					? 'Signing in'
					: 'Sign in'}
		</button>
		<button
			type="button"
			class="btn-ghost w-full"
			onclick={() => (mode = mode === 'link' ? 'password' : 'link')}
		>
			{mode === 'link' ? 'Use my password instead' : 'Sign in with an email link instead'}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		New to KubeLab? <a class="font-medium text-fg underline" href="/signup">
			Create a free account
		</a>
	</p>
</AuthShell>
