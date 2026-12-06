<script lang="ts">
	import { onMount } from 'svelte';
	import { safeNext } from '#lib/next.ts';
	import { codeOf, signInError } from '#lib/mfa.ts';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { KeyRound } from '@lucide/svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';

	let { data } = $props();
	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let email = $state('');
	let password = $state('');
	let otp = $state('');
	let mode = $state<'password' | 'link' | 'code'>('password');
	let codeSent = $state(false);
	let busy = $state(false);
	let error = $state(signInError(page.url.searchParams.get('error')));
	let unverified = $state(false);
	let passkeys = $state(false);

	const others = {
		password: 'Use my password',
		link: 'Email me a link',
		code: 'Email me a code'
	} as const;

	const done = () => goto(next, { refreshAll: true });

	onMount(() => {
		if (typeof PublicKeyCredential === 'undefined') return;
		passkeys = true;
		// Conditional UI: the browser offers saved passkeys in the email field's autofill.
		PublicKeyCredential.isConditionalMediationAvailable?.().then(async (ok) => {
			if (!ok) return;
			const { error: err } = await authClient.signIn.passkey({ autoFill: true });
			if (!err) done();
		});
	});

	async function withPasskey() {
		busy = true;
		error = '';
		const { error: err } = await authClient.signIn.passkey();
		busy = false;
		if (!err) return done();
		error =
			noAnswerError(err) ??
			(['AUTH_CANCELLED', 'ERROR_CEREMONY_ABORTED'].includes(codeOf(err))
				? 'Passkey sign-in was cancelled. Try again or use another way.'
				: 'That passkey did not work. Try again or use another way.');
	}

	function switchTo(m: typeof mode) {
		mode = m;
		error = '';
		codeSent = false;
		otp = '';
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		unverified = false;
		if (mode === 'link') {
			const { error: err } = await authClient.signIn.magicLink({
				email,
				callbackURL: next,
				errorCallbackURL: '/login'
			});
			busy = false;
			const lost = noAnswerError(err);
			if (lost) return (error = lost);
			if (err?.status === 429) return (error = 'Too many requests. Wait a minute, then try again.');
			sessionStorage.setItem('kl_check', email);
			return goto('/check-email?link=1');
		}
		if (mode === 'code') {
			if (!codeSent) {
				const { error: err } = await authClient.emailOtp.sendVerificationOtp({
					email,
					type: 'sign-in'
				});
				busy = false;
				if (err)
					error =
						noAnswerError(err) ??
						(err.status === 429
							? 'Too many codes. Wait a minute, then try again.'
							: 'We could not send a code. Try again.');
				else codeSent = true;
				return;
			}
			const { error: err } = await authClient.signIn.emailOtp({ email, otp });
			busy = false;
			if (!err) return done();
			error =
				noAnswerError(err) ??
				(codeOf(err) === 'TWO_FACTOR_REQUIRED'
					? signInError('failed_to_create_session')
					: err.status === 429
						? 'Too many attempts. Wait a minute, then try again.'
						: codeOf(err) === 'TOO_MANY_ATTEMPTS'
							? 'Too many wrong codes. Send a new one.'
							: 'That code is wrong or has expired.');
			return;
		}
		// No callbackURL: Better Auth would add a full-page redirect that races goto.
		const { data: res, error: err } = await authClient.signIn.email({ email, password });
		busy = false;
		if (res && 'twoFactorRedirect' in res && res.twoFactorRedirect)
			return goto(`/two-factor?next=${encodeURIComponent(next)}`);
		if (!err) return done();
		const adminFirst = codeOf(err) === 'ADMIN_EMAIL_FIRST';
		unverified = err.status === 403 && !adminFirst;
		error =
			noAnswerError(err) ??
			(adminFirst
				? 'Admins without two-factor sign in with an email code or link first. Then turn on two-factor.'
				: unverified
					? 'Confirm your email first. We can send the link again.'
					: err.status === 429
						? 'Too many attempts. Try again in 10 seconds.'
						: 'That email and password do not match. Just signed up? Open the link in your email first.');
	}

	async function resend() {
		await authClient.sendVerificationEmail({ email, callbackURL: '/app' });
		sessionStorage.setItem('kl_check', email);
		goto('/check-email');
	}

	const label = $derived(
		mode === 'link'
			? busy
				? 'Sending link'
				: 'Email me a sign-in link'
			: mode === 'code'
				? codeSent
					? busy
						? 'Signing in'
						: 'Sign in with the code'
					: busy
						? 'Sending code'
						: 'Email me a code'
				: busy
					? 'Signing in'
					: 'Sign in'
	);
</script>

<svelte:head><title>Sign in · KubeLab</title></svelte:head>

<AuthShell title="Sign in" subtitle="Your lab is where you left it.">
	<SocialButtons providers={data.providers} {next} />
	{#if passkeys}
		<button type="button" class="mb-6 btn-secondary w-full" disabled={busy} onclick={withPasskey}>
			<KeyRound class="size-4" aria-hidden="true" />
			Sign in with a passkey
		</button>
	{/if}
	<form class="space-y-4" method="POST" onsubmit={submit}>
		<div>
			<label class="label" for="email">Email</label>
			<input
				class="field"
				id="email"
				type="email"
				autocomplete="username webauthn"
				required
				readonly={codeSent}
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
		{:else if mode === 'code' && codeSent}
			<div>
				<label class="label" for="otp">Code from the email</label>
				<input
					class="field font-mono tracking-widest"
					id="otp"
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
					required
					aria-describedby="otp-help"
					bind:value={otp}
				/>
				<p id="otp-help" class="mt-1.5 text-sm text-muted">
					We sent 6 digits to {email}. The code expires in 5 minutes.
					<button type="button" class="underline" onclick={() => ((codeSent = false), (otp = ''))}>
						Send a new code
					</button>
				</p>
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
		<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>{label}</button>
		<div class="grid grid-cols-2 gap-2">
			{#each Object.entries(others).filter(([m]) => m !== mode) as [m, text] (m)}
				<button type="button" class="btn-ghost w-full" onclick={() => switchTo(m as typeof mode)}>
					{text}
				</button>
			{/each}
		</div>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		New to KubeLab? <a class="font-medium text-fg underline" href="/signup">
			Create a free account
		</a>
	</p>
</AuthShell>
