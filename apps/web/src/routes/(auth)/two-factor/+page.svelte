<script lang="ts">
	import { safeNext } from '#lib/next.ts';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';

	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let code = $state('');
	let backup = $state(false);
	let trustDevice = $state(false);
	let busy = $state(false);
	let error = $state('');
	let expired = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		const { error: err } = backup
			? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice })
			: await authClient.twoFactor.verifyTotp({ code: code.trim(), trustDevice });
		busy = false;
		if (!err) return goto(next, { invalidateAll: true });
		expired = codeOf(err) === 'INVALID_TWO_FACTOR_COOKIE';
		error =
			noAnswerError(err) ??
			(expired
				? 'This sign-in timed out after 10 minutes.'
				: codeOf(err) === 'ACCOUNT_TEMPORARILY_LOCKED'
					? 'Too many wrong codes. Wait 15 minutes, then sign in again.'
					: err.status === 429
						? 'Too many attempts. Wait 10 seconds, then try again.'
						: backup
							? 'That backup code is wrong or already used.'
							: 'That code is wrong. Check the time on your phone and use the newest code.');
	}

	function toggle() {
		backup = !backup;
		code = '';
		error = '';
	}
</script>

<svelte:head><title>Two-factor sign-in · KubeLab</title></svelte:head>

<AuthShell
	title="Enter your code"
	subtitle={backup
		? 'Type one of the backup codes you saved. Each works once.'
		: 'Open your authenticator app and type the 6-digit code for KubeLab.'}
>
	<form class="space-y-4" method="POST" onsubmit={submit}>
		<div>
			<label class="label" for="code">{backup ? 'Backup code' : 'Authentication code'}</label>
			{#if backup}
				<input
					class="field font-mono"
					id="code"
					autocomplete="off"
					spellcheck="false"
					required
					bind:value={code}
				/>
			{:else}
				<input
					class="field font-mono tracking-widest"
					id="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					pattern={'[0-9]{6}'}
					maxlength="6"
					required
					bind:value={code}
				/>
			{/if}
		</div>
		<div>
			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" aria-describedby="trust-help" bind:checked={trustDevice} />
				Trust this browser for 30 days
			</label>
			<p id="trust-help" class="mt-1 ml-6 text-xs text-muted">
				Admin accounts always ask for a code.
			</p>
		</div>
		{#if error}
			<div class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
				{error}
				{#if expired}<a class="ml-1 font-medium underline" href="/login">Sign in again</a>{/if}
			</div>
		{/if}
		<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
			{busy ? 'Checking' : 'Continue'}
		</button>
		<button type="button" class="btn-ghost w-full" onclick={toggle}>
			{backup ? 'Use my authenticator app' : 'Use a backup code'}
		</button>
	</form>
	<p class="mt-6 text-center text-sm text-muted">
		Lost your phone and your backup codes? Write to
		<a class="font-medium text-fg underline" href="mailto:support@kubelab.ch">
			support@kubelab.ch
		</a>.
	</p>
</AuthShell>
