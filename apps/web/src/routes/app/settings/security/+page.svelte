<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { encode } from 'uqr';
	import { authClient } from '#lib/auth-client.ts';
	import { codeOf } from '#lib/mfa.ts';

	let { data, form } = $props();
	let signingOut = $state(false);
	const when = (d: Date) =>
		d.toLocaleDateString('en-CH', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: 'Europe/Zurich'
		});

	// Passkeys
	let supported = $state(true);
	let newName = $state('');
	let keyCode = $state('');
	let editing = $state('');
	let editName = $state('');
	let removing = $state('');
	let busy = $state('');
	let keyError = $state('');
	let keyStatus = $state('');

	onMount(() => (supported = typeof PublicKeyCredential !== 'undefined'));

	// The buttons that open an edit or a removal disappear with it: focus moves on by hand.
	const focusId = async (id: string) => {
		await tick();
		document.getElementById(id)?.focus();
	};
	function stopEdit(id: string) {
		editing = '';
		focusId(`rename-btn-${id}`);
	}

	const fresh = 'Sign in again first. We ask for a recent sign-in before this change.';
	const locked = 'Too many wrong codes. Wait 15 minutes, then try again.';

	/** The code first: a refusal after the browser prompt would leave a passkey on the device. */
	async function checkCode() {
		const r = await fetch('/app/settings/security/passkey-code', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ code: keyCode.trim() })
		}).catch(() => null);
		// Signed out, the request follows a redirect to the login page: that is no pass.
		if (r?.ok && !r.redirected) return null;
		const { code = '' } = (await r?.json().catch(() => ({}))) ?? {};
		return { code, status: r?.status ?? 0 };
	}

	async function addKey(e: SubmitEvent) {
		e.preventDefault();
		busy = 'add';
		keyError = keyStatus = '';
		const refused = data.twoFactor ? await checkCode() : null;
		const { error } = refused
			? { error: refused }
			: await authClient.passkey.addPasskey({ name: newName.trim() || undefined });
		busy = '';
		if (error) {
			const c = codeOf(error);
			keyError =
				c === 'SESSION_NOT_FRESH'
					? fresh
					: ['INVALID_CODE', 'INVALID_BACKUP_CODE', 'CODE_REQUIRED'].includes(c)
						? 'That code is wrong or already used.'
						: c === 'ACCOUNT_TEMPORARILY_LOCKED'
							? locked
							: error.status === 429
								? 'Too many attempts. Wait 10 seconds, then try again.'
								: c === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
									? 'This device already has a passkey for your account.'
									: [
												'ERROR_CEREMONY_ABORTED',
												'AUTH_CANCELLED',
												'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'
										  ].includes(c)
										? 'Adding the passkey was cancelled.'
										: 'We could not add the passkey. Try again.';
			return;
		}
		newName = keyCode = '';
		keyStatus = 'Passkey added';
		await refreshAll();
	}

	async function rename(e: SubmitEvent, id: string) {
		e.preventDefault();
		busy = id;
		keyError = keyStatus = '';
		const { error } = await authClient.passkey.updatePasskey({ id, name: editName.trim() });
		busy = '';
		if (error) return (keyError = 'We could not rename the passkey. Try again.');
		keyStatus = 'Passkey renamed';
		await refreshAll();
		stopEdit(id);
	}

	async function remove(id: string) {
		busy = id;
		keyError = keyStatus = '';
		const { error } = await authClient.passkey.deletePasskey({ id });
		busy = removing = '';
		if (error) return (keyError = 'We could not remove the passkey. Try again.');
		keyStatus = 'Passkey removed';
		await refreshAll();
		focusId('pk-h');
	}

	// Two-factor
	let step = $state<'' | 'password' | 'scan' | 'codes' | 'off'>('');
	let password = $state('');
	let code = $state('');
	let uri = $state('');
	let backupCodes = $state<string[]>([]);
	let tfError = $state('');
	let tfStatus = $state('');

	const secret = $derived(uri ? (new URL(uri).searchParams.get('secret') ?? '') : '');
	const qr = $derived.by(() => {
		if (!uri) return null;
		const { data: m, size } = encode(uri, { border: 2 });
		let d = '';
		m.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
		return { d, size };
	});

	const wrongPassword = (status: number, c?: string) =>
		c === 'SESSION_NOT_FRESH'
			? fresh
			: status === 429
				? 'Too many attempts. Wait 10 seconds, then try again.'
				: 'Your password is not correct.';

	async function start(e: SubmitEvent) {
		e.preventDefault();
		busy = 'tf';
		tfError = tfStatus = '';
		const { data: res, error } = await authClient.twoFactor.enable({ password });
		busy = '';
		if (error || !res || !('totpURI' in res))
			return (tfError = wrongPassword(error?.status ?? 400, codeOf(error)));
		password = '';
		uri = res.totpURI;
		backupCodes = res.backupCodes;
		step = 'scan';
	}

	async function verify(e: SubmitEvent) {
		e.preventDefault();
		busy = 'tf';
		tfError = '';
		const { error } = await authClient.twoFactor.verifyTotp({ code: code.trim() });
		busy = '';
		if (error)
			return (tfError =
				error.status === 429
					? 'Too many attempts. Wait 10 seconds, then try again.'
					: 'That code is wrong. Check the time on your phone and use the newest code.');
		code = uri = '';
		step = 'codes';
	}

	async function finish() {
		if (data.adminRequired) return goto('/admin', { refreshAll: true });
		// Reload first, so the section never shows the old state.
		await refreshAll();
		step = '';
		backupCodes = [];
		tfStatus = 'Two-factor sign-in is on';
	}

	async function turnOff(e: SubmitEvent) {
		e.preventDefault();
		busy = 'tf';
		tfError = tfStatus = '';
		// The server also wants a current code here (auth.ts), which the typed client lacks.
		const { error } = await authClient.$fetch('/two-factor/disable', {
			method: 'POST',
			body: { password, code: code.trim() }
		});
		busy = '';
		if (error)
			return (tfError = ['INVALID_CODE', 'INVALID_BACKUP_CODE'].includes(codeOf(error))
				? 'That code is wrong or already used.'
				: codeOf(error) === 'ACCOUNT_TEMPORARILY_LOCKED'
					? locked
					: wrongPassword(error.status, codeOf(error)));
		password = code = '';
		await refreshAll();
		step = '';
		tfStatus = 'Two-factor sign-in is off';
	}

	function cancel() {
		step = '';
		password = code = uri = tfError = '';
		backupCodes = [];
	}

	const date = (d: Date | string | null) =>
		d ? new Date(d).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'unknown date';
</script>

<svelte:head><title>Security · Settings · KubeLab</title></svelte:head>

<div class="space-y-6">
	{#if data.adminRequired && !data.twoFactor}
		<div class="rounded-lg bg-warning-50 px-4 py-3 text-sm text-warning-700" role="alert">
			Admins need two-factor sign-in. Turn it on below to open the admin console.
		</div>
	{/if}

	<section class="card p-5" aria-labelledby="pk-h">
		<h2 id="pk-h" class="font-semibold focus:outline-none" tabindex="-1">Passkeys</h2>
		<p class="mt-0.5 text-sm text-muted">
			A passkey signs you in with your fingerprint, face or device PIN. It replaces both the
			password and the code.
		</p>

		{#if data.passkeys.length}
			<ul class="mt-4 divide-y divide-line">
				{#each data.passkeys as k (k.id)}
					<li class="flex flex-wrap items-center justify-between gap-3 py-3">
						{#if editing === k.id}
							<form class="flex flex-1 items-end gap-2" onsubmit={(e) => rename(e, k.id)}>
								<div class="flex-1">
									<label class="label" for="rename-{k.id}">Passkey name</label>
									<input
										class="field"
										id="rename-{k.id}"
										maxlength="60"
										required
										bind:value={editName}
										{@attach (el) => el.focus()}
									/>
								</div>
								<button class="btn-primary btn-sm" disabled={busy === k.id}>Save</button>
								<button type="button" class="btn-ghost btn-sm" onclick={() => stopEdit(k.id)}>
									Cancel
								</button>
							</form>
						{:else}
							<span class="text-sm">
								<span class="font-medium">{k.name || 'Passkey'}</span>
								<span class="ml-2 text-muted">Added {date(k.createdAt)}</span>
							</span>
							<span class="flex gap-2">
								{#if removing === k.id}
									<button
										class="btn-danger btn-sm"
										disabled={busy === k.id}
										aria-busy={busy === k.id}
										onclick={() => remove(k.id)}
									>
										Yes, remove {k.name || 'passkey'}
									</button>
									<button
										class="btn-ghost btn-sm"
										{@attach (el) => el.focus()}
										onclick={() => ((removing = ''), focusId(`remove-btn-${k.id}`))}
									>
										Keep
									</button>
								{:else}
									<button
										id="rename-btn-{k.id}"
										class="btn-secondary btn-sm"
										aria-label="Rename {k.name || 'passkey'}"
										onclick={() => ((editing = k.id), (editName = k.name ?? ''))}
									>
										Rename
									</button>
									<button
										id="remove-btn-{k.id}"
										class="btn-secondary btn-sm"
										aria-label="Remove {k.name || 'passkey'}"
										onclick={() => (removing = k.id)}
									>
										Remove
									</button>
								{/if}
							</span>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-4 rounded-md bg-subtle px-3 py-2 text-sm text-muted">No passkeys yet.</p>
		{/if}

		{#if supported}
			<form class="mt-4 flex flex-wrap items-end gap-2" onsubmit={addKey}>
				<!-- At least 14rem: on a phone the button wraps below instead of squeezing the name. -->
				<div class="min-w-56 flex-1">
					<label class="label" for="pk-name">Name for the new passkey (optional)</label>
					<input
						class="field"
						id="pk-name"
						maxlength="60"
						placeholder="For example: Work laptop"
						bind:value={newName}
					/>
				</div>
				{#if data.twoFactor}
					<div class="w-48">
						<label class="label" for="pk-code">Authenticator code</label>
						<input
							class="field font-mono"
							id="pk-code"
							autocomplete="one-time-code"
							spellcheck="false"
							required
							aria-describedby="pk-code-help"
							bind:value={keyCode}
						/>
					</div>
				{/if}
				<button class="btn-primary" disabled={busy === 'add'} aria-busy={busy === 'add'}>
					{busy === 'add' ? 'Waiting for your device' : 'Add a passkey'}
				</button>
			</form>
			{#if data.twoFactor}
				<p id="pk-code-help" class="mt-1.5 text-sm text-muted">
					A passkey skips the code at sign-in, so adding one asks for a code or a backup code.
				</p>
			{/if}
		{:else}
			<p class="mt-4 text-sm text-muted">This browser does not support passkeys.</p>
		{/if}
		{#if keyError}
			<p class="mt-2 text-sm text-danger-700" role="alert">{keyError}</p>
		{:else if keyStatus}
			<p class="mt-2 text-sm text-success-600" role="status">{keyStatus}</p>
		{/if}
	</section>

	<section class="card p-5" aria-labelledby="tf-h">
		<div class="flex items-center justify-between gap-3">
			<h2 id="tf-h" class="font-semibold">Two-factor sign-in</h2>
			<span
				class="rounded-full px-2 py-0.5 text-xs font-medium {data.twoFactor
					? 'bg-success-50 text-success-600'
					: 'bg-subtle text-muted'}"
			>
				{data.twoFactor ? 'On' : 'Off'}
			</span>
		</div>
		<p class="mt-0.5 text-sm text-muted">
			After your password, we ask for a code from an authenticator app. With it on, email links,
			email codes and connected accounts no longer sign you in. Passkeys still do.
		</p>

		{#if step === 'scan'}
			<form class="mt-4 space-y-4" onsubmit={verify}>
				<p class="text-sm">1. Scan this code with your authenticator app.</p>
				{#if qr}
					<svg
						class="size-44 rounded-md bg-white"
						viewBox="0 0 {qr.size} {qr.size}"
						shape-rendering="crispEdges"
						role="img"
						aria-label="QR code for your authenticator app"
					>
						<path d={qr.d} fill="#000" />
					</svg>
				{/if}
				<p class="text-sm text-muted">
					No camera? Type this key instead:
					<span class="font-mono break-all text-fg" data-testid="totp-secret">{secret}</span>
				</p>
				<div>
					<label class="label" for="tf-code">2. Type the 6-digit code it shows</label>
					<input
						class="field font-mono tracking-widest"
						id="tf-code"
						inputmode="numeric"
						autocomplete="one-time-code"
						pattern={'[0-9]{6}'}
						maxlength="6"
						required
						bind:value={code}
					/>
				</div>
				<div class="flex gap-2">
					<button class="btn-primary btn-sm" disabled={busy === 'tf'} aria-busy={busy === 'tf'}>
						{busy === 'tf' ? 'Checking' : 'Turn on'}
					</button>
					<button type="button" class="btn-ghost btn-sm" onclick={cancel}>Cancel</button>
				</div>
			</form>
		{:else if step === 'codes'}
			<div class="mt-4 space-y-3">
				<p class="text-sm font-medium" role="status">
					Two-factor sign-in is on. Save these backup codes now.
				</p>
				<p class="text-sm text-muted">
					Each code works once if you lose your phone. We show them only this time.
				</p>
				<ul
					class="grid grid-cols-2 gap-1 rounded-md bg-subtle p-3 font-mono text-sm"
					data-testid="backup-codes"
				>
					{#each backupCodes as c (c)}<li>{c}</li>{/each}
				</ul>
				<div class="flex gap-2">
					<button
						class="btn-secondary btn-sm"
						onclick={() => navigator.clipboard?.writeText(backupCodes.join('\n'))}
					>
						Copy codes
					</button>
					<button class="btn-primary btn-sm" onclick={finish}>I saved them</button>
				</div>
			</div>
		{:else if step === 'password' || step === 'off'}
			<form class="mt-4 space-y-4" onsubmit={step === 'off' ? turnOff : start}>
				{#if step === 'password' && data.passkeys.length}
					<div class="rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700" role="note">
						Your passkeys sign in without a code:
						{data.passkeys
							.map((k) => `${k.name || 'Passkey'} (added ${date(k.createdAt)})`)
							.join(', ')}. Remove any you did not add in
						<a class="underline" href="#pk-h">Passkeys</a> above.
					</div>
				{/if}
				<div>
					<label class="label" for="tf-pw">Your password</label>
					<input
						class="field"
						id="tf-pw"
						type="password"
						autocomplete="current-password"
						required
						bind:value={password}
					/>
				</div>
				{#if step === 'off'}
					<div>
						<label class="label" for="tf-off-code">Code from your authenticator app</label>
						<input
							class="field font-mono"
							id="tf-off-code"
							autocomplete="one-time-code"
							spellcheck="false"
							required
							aria-describedby="tf-off-help"
							bind:value={code}
						/>
						<p id="tf-off-help" class="mt-1.5 text-sm text-muted">
							Lost your phone? A backup code works too.
						</p>
					</div>
				{/if}
				<div class="flex gap-2">
					<button
						class={step === 'off' ? 'btn-danger btn-sm' : 'btn-primary btn-sm'}
						disabled={busy === 'tf'}
						aria-busy={busy === 'tf'}
					>
						{busy === 'tf' ? 'Checking' : step === 'off' ? 'Turn off' : 'Continue'}
					</button>
					<button type="button" class="btn-ghost btn-sm" onclick={cancel}>Cancel</button>
				</div>
			</form>
		{:else if !data.hasPassword}
			<p class="mt-4 rounded-md bg-subtle px-3 py-2 text-sm text-muted">
				Two-factor sign-in protects a password, and you have none yet.
				<a class="underline" href="/app/settings/account">Set a password</a> first{data.admin
					? ': admins need two-factor sign-in, and a passkey does not count for /admin.'
					: ', or add a passkey.'}
			</p>
		{:else if data.twoFactor && data.admin}
			<p class="mt-4 rounded-md bg-subtle px-3 py-2 text-sm text-muted">
				Admins keep two-factor sign-in on.
			</p>
		{:else if data.twoFactor}
			<button class="mt-4 btn-secondary btn-sm" onclick={() => (step = 'off')}>
				Turn off two-factor sign-in
			</button>
		{:else}
			<button class="mt-4 btn-primary btn-sm" onclick={() => (step = 'password')}>
				Turn on two-factor sign-in
			</button>
		{/if}
		{#if tfError}
			<p class="mt-2 text-sm text-danger-700" role="alert">{tfError}</p>
		{:else if tfStatus}
			<p class="mt-2 text-sm text-success-600" role="status">{tfStatus}</p>
		{/if}
	</section>

	<section class="card" aria-labelledby="ses-h">
		<div class="p-5">
			<h2 id="ses-h" class="font-semibold">Signed-in devices</h2>
			<p class="mt-0.5 text-sm text-muted">
				Every browser where you are signed in. Sign out the ones you do not use any more.
			</p>
			<ul class="mt-4 divide-y divide-line">
				{#each data.sessions as s, i (i)}
					<li class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
						<span>
							<span class="font-medium">{s.device}</span>
							{#if s.current}<span class="ml-2 badge h-5 px-2">This device</span>{/if}
						</span>
						<span class="text-muted">
							Signed in {when(s.since)}, last active {when(s.active)}
						</span>
					</li>
				{/each}
			</ul>
			{#if data.moreSessions}
				<p class="mt-1 text-sm text-muted">
					{data.moreSessions === 1
						? '1 more browser is signed in.'
						: `${data.moreSessions} more browsers are signed in.`}
				</p>
			{/if}
		</div>
		<form
			method="POST"
			action="?/signOutOthers"
			class="flex items-center justify-end gap-3 border-t border-line px-5 py-3"
			use:enhance={() => {
				signingOut = true;
				return async ({ update }) => {
					await update();
					signingOut = false;
				};
			}}
		>
			{#if form?.sessions?.error}
				<p class="mr-auto text-sm text-danger-700" role="alert">{form.sessions.error}</p>
			{:else if form?.sessions}
				<p class="mr-auto text-sm text-success-600" role="status">
					You are signed out everywhere else.
				</p>
			{/if}
			<button
				class="btn-secondary btn-sm"
				disabled={signingOut || data.sessions.length < 2 || data.impersonating}
				aria-busy={signingOut}
			>
				{signingOut ? 'Signing out' : 'Sign out everywhere else'}
			</button>
		</form>
	</section>
</div>
