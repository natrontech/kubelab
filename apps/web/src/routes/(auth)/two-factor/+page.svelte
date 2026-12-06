<script lang="ts">
	import { onMount } from 'svelte';
	import { safeNext } from '#lib/next.ts';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import AuthShell from '#lib/components/AuthShell.svelte';
	import { authClient, noAnswerError } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	const next = $derived(safeNext(page.url.searchParams.get('next')));
	let code = $state('');
	let backup = $state(false);
	let trustDevice = $state(false);
	let busy = $state(false);
	// Disabled until hydrated: a click before that posts the form natively, and the route has no action (405).
	let ready = $state(false);
	onMount(() => (ready = true));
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
		if (!err) return goto(next, { refreshAll: true });
		// After 5 wrong codes the sign-in is over, like after 10 minutes.
		const tooMany = codeOf(err) === 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE';
		expired = tooMany || codeOf(err) === 'INVALID_TWO_FACTOR_COOKIE';
		error =
			noAnswerError(err) ??
			(tooMany
				? m.two_factor_err_too_many()
				: expired
					? m.two_factor_err_expired()
					: codeOf(err) === 'ACCOUNT_TEMPORARILY_LOCKED'
						? m.two_factor_err_locked()
						: err.status === 429
							? m.two_factor_err_attempts()
							: backup
								? m.two_factor_err_backup()
								: m.two_factor_err_code());
	}

	function toggle() {
		backup = !backup;
		code = '';
		error = '';
	}
</script>

<svelte:head><title>{m.two_factor_page_title()}</title></svelte:head>

<AuthShell
	title={m.two_factor_title()}
	subtitle={backup ? m.two_factor_backup_help() : m.two_factor_app_help()}
>
	<form class="space-y-4" method="POST" onsubmit={submit}>
		<div>
			<label class="label" for="code">
				{backup ? m.two_factor_backup_label() : m.two_factor_app_label()}
			</label>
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
				{m.two_factor_trust()}
			</label>
			<p id="trust-help" class="mt-1 ml-6 text-xs text-muted">{m.two_factor_trust_help()}</p>
		</div>
		{#if error}
			<div class="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger-600" role="alert">
				{error}
				{#if expired}<a class="ml-1 font-medium underline" href={href('/login')}>
						{m.two_factor_sign_in_again()}
					</a>{/if}
			</div>
		{/if}
		<button class="btn-primary w-full" disabled={busy || !ready} aria-busy={busy}>
			{busy ? m.two_factor_checking() : m.two_factor_continue()}
		</button>
		<button type="button" class="btn-ghost w-full" onclick={toggle}>
			{backup ? m.two_factor_use_app() : m.two_factor_use_backup()}
		</button>
	</form>
	<p class="mt-6 text-center text-sm">
		<a class="font-medium underline" href={href('/login')}>{m.auth_back()}</a>
	</p>
	<p class="mt-2 text-center text-sm text-muted">
		{m.two_factor_lost()}
		<a class="font-medium text-fg underline" href="mailto:support@kubelab.ch">
			support@kubelab.ch
		</a>.
	</p>
</AuthShell>
