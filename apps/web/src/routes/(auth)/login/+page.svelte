<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { safeNext, withNext } from '#lib/next.ts';
	import { codeOf, signInError } from '#lib/mfa.ts';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { KeyRound } from '@lucide/svelte';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import SocialButtons from '#lib/components/SocialButtons.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data } = $props();
	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let email = $state('');
	let otp = $state('');
	// No passwords (ADR 0011): a passkey, a provider, or proof of the mailbox.
	let mode = $state<'code' | 'link'>('code');
	let codeSent = $state(false);
	let busy = $state(false);
	// Disabled until hydrated: a click before that posts the form natively, and the route has no action (405).
	let ready = $state(false);
	onMount(() => (ready = true));
	let error = $state(signInError(page.url.searchParams.get('error')));
	let passkeys = $state(false);

	// A closed passkey prompt: simplewebauthn passes NotAllowedError through.
	const CANCELLED = [
		'AUTH_CANCELLED',
		'ERROR_CEREMONY_ABORTED',
		'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'
	];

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
			(codeOf(err) === 'BANNED_USER'
				? m.auth_err_banned()
				: CANCELLED.includes(codeOf(err))
					? m.login_err_passkey_cancelled()
					: m.login_err_passkey());
	}

	// The clicked button leaves the page: focus goes where the next step is, not to <body>.
	async function focusNext() {
		await tick();
		const id = !email ? 'email' : 'login-submit';
		document.getElementById(id)?.focus();
	}

	function switchMode() {
		mode = mode === 'code' ? 'link' : 'code';
		error = '';
		codeSent = false;
		otp = '';
		focusNext();
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		if (mode === 'link') {
			const { error: err } = await authClient.signIn.magicLink({
				email,
				callbackURL: next,
				errorCallbackURL: href('/login')
			});
			busy = false;
			const lost = noAnswerError(err);
			if (lost) return (error = lost);
			if (err)
				return (error = err.status === 429 ? m.auth_err_requests() : m.login_err_link_send());
			sessionStorage.setItem('kl_check', email);
			return goto(href(withNext('/check-email?link=1', next)));
		}
		if (!codeSent) {
			const { error: err } = await authClient.emailOtp.sendVerificationOtp({
				email,
				type: 'sign-in'
			});
			busy = false;
			if (err)
				error =
					noAnswerError(err) ??
					(codeOf(err) === 'TOO_MANY_CODES'
						? m.login_err_codes_hour()
						: err.status === 429
							? m.login_err_codes()
							: m.login_err_code_send());
			else codeSent = true;
			return;
		}
		const { error: err } = await authClient.signIn.emailOtp({ email, otp });
		busy = false;
		if (!err) return done();
		error =
			noAnswerError(err) ??
			(codeOf(err) === 'ADMIN_PASSKEY'
				? signInError('failed_to_create_session')
				: codeOf(err) === 'BANNED_USER'
					? m.auth_err_banned()
					: codeOf(err) === 'TOO_MANY_CODES'
						? m.login_err_codes_hour()
						: err.status === 429
							? m.login_err_attempts_minute()
							: codeOf(err) === 'TOO_MANY_ATTEMPTS'
								? m.login_err_wrong_codes()
								: m.login_err_code());
	}

	const label = $derived(
		mode === 'link'
			? busy
				? m.login_sending_link()
				: m.login_send_link()
			: codeSent
				? busy
					? m.login_signing_in()
					: m.login_with_code()
				: busy
					? m.login_sending_code()
					: m.login_send_code()
	);
</script>

<svelte:head><title>{m.login_page_title()}</title></svelte:head>

{#snippet passkey()}
	<button type="button" class="btn-secondary w-full" disabled={busy} onclick={withPasskey}>
		<KeyRound class="size-4" aria-hidden="true" />
		{m.login_passkey()}
	</button>
{/snippet}

<AuthShell title={m.auth_sign_in()} subtitle={m.login_subtitle()}>
	<!-- The passkey sits with the providers, above the divider: the email field belongs to the form. -->
	<SocialButtons providers={data.providers} {next} children={passkeys ? passkey : undefined} />
	<form class="space-y-4" method="POST" onsubmit={submit}>
		<div>
			<label class="label" for="email">{m.auth_email()}</label>
			<input
				class="field"
				id="email"
				type="email"
				autocomplete="username webauthn"
				required
				readonly={codeSent}
				aria-describedby={error ? 'login-error' : undefined}
				bind:value={email}
			/>
		</div>
		{#if mode === 'code' && codeSent}
			<div>
				<label class="label" for="otp">{m.login_code_label()}</label>
				<input
					class="field font-mono tracking-widest"
					id="otp"
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
					required
					aria-describedby={error ? 'otp-help login-error' : 'otp-help'}
					bind:value={otp}
					{@attach (el) => el.focus()}
				/>
				<p id="otp-help" class="mt-1.5 text-sm text-muted">
					{m.login_code_help({ email })}
					<button
						type="button"
						class="underline"
						onclick={() => ((codeSent = false), (otp = ''), focusNext())}
					>
						{m.login_code_new()}
					</button>
				</p>
			</div>
		{/if}
		{#if error}
			<div
				id="login-error"
				class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600"
				role="alert"
			>
				{error}
			</div>
		{/if}
		<button id="login-submit" class="btn-primary w-full" disabled={busy || !ready} aria-busy={busy}>
			{label}
		</button>
		<button type="button" class="btn-ghost w-full" onclick={switchMode}>
			{mode === 'code' ? m.login_email_link() : m.login_email_code()}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		{m.login_new()}
		<a class="font-medium text-fg underline" href={href(withNext('/signup', next))}>
			{m.login_create()}
		</a>
	</p>
</AuthShell>
