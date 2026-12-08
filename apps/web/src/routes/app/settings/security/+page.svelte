<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { enhance } from '$app/forms';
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

	// Adding a passkey needs a sign-in from the last 10 minutes (auth.ts). `expired`: this page
	// stayed open past them, and the server said so.
	let expired = $state(false);
	const stale = $derived(!data.fresh || expired);

	async function addKey(e: SubmitEvent) {
		e.preventDefault();
		busy = 'add';
		keyError = keyStatus = '';
		const { error } = await authClient.passkey.addPasskey({ name: newName.trim() || undefined });
		busy = '';
		if (error) {
			const c = codeOf(error);
			// The form gives way to "Sign in again", and focus goes with it.
			if (c === 'SESSION_NOT_FRESH') return ((expired = true), focusId('reauth'));
			keyError =
				error.status === 429
					? 'Too many attempts. Wait 10 seconds, then try again.'
					: c === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED'
						? 'This device already has a passkey for your account.'
						: [
									'ERROR_CEREMONY_ABORTED',
									'AUTH_CANCELLED',
									'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY'
							  ].includes(c)
							? 'Adding the passkey was canceled.'
							: 'We could not add the passkey. Try again.';
			return;
		}
		if (data.adminRequired) return goto('/admin', { refreshAll: true });
		newName = '';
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
		if (error)
			return (keyError =
				codeOf(error) === 'ADMIN_KEEPS_PASSKEY'
					? 'Admins keep at least one passkey. Add another one first.'
					: 'We could not remove the passkey. Try again.');
		keyStatus = 'Passkey removed';
		await refreshAll();
		focusId('pk-h');
	}

	const date = (d: Date | string | null) =>
		d ? new Date(d).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'unknown date';
</script>

<svelte:head><title>Security · Settings · KubeLab</title></svelte:head>

<div class="space-y-6">
	{#if data.adminRequired && !data.passkeys.length}
		<div class="rounded-lg bg-warning-50 px-4 py-3 text-sm text-warning-700" role="alert">
			Admins need a passkey. Add one below to open the admin console.
		</div>
	{/if}

	<section class="card p-5" aria-labelledby="pk-h">
		<h2 id="pk-h" class="font-semibold focus:outline-none" tabindex="-1">Passkeys</h2>
		<p class="mt-0.5 text-sm text-muted">
			A passkey signs you in with your fingerprint, face or device PIN, without a code from your
			email.{data.admin ? ' As an admin, you sign in only with a passkey.' : ''}
		</p>
		<!-- After a sign-in round trip, or on a shared browser: say whose passkeys these are. -->
		<p class="mt-2 text-sm text-muted">
			Signed in as <span class="font-medium break-all text-fg">{data.user?.email}</span>.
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

		{#if supported && stale}
			<!-- A plain form post: the action signs out, and the sign-in page comes back here. -->
			<form
				method="POST"
				action="?/reauth{data.adminRequired ? '&required=admin' : ''}"
				class="mt-4 flex flex-wrap items-center justify-between gap-3"
			>
				<!-- An admin with a passkey signs in only with it (ADR 0011): without it, the button locks them out. -->
				<p id="reauth-why" class="text-sm text-muted">
					A new passkey needs a sign-in from the last 10 minutes. The button signs you out here and
					asks you to sign in again. You come back to this page.
					{#if data.admin && data.passkeys.length}
						That sign-in needs a passkey you already have. Without one at hand, stay signed in.
					{/if}
				</p>
				<button id="reauth" class="btn-primary" aria-describedby="reauth-why">
					Sign in again to add a passkey
				</button>
			</form>
		{:else if supported}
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
				<button class="btn-primary" disabled={busy === 'add'} aria-busy={busy === 'add'}>
					{busy === 'add' ? 'Waiting for your device' : 'Add a passkey'}
				</button>
			</form>
		{:else}
			<p class="mt-4 text-sm text-muted">This browser does not support passkeys.</p>
		{/if}
		{#if keyError}
			<p class="mt-2 text-sm text-danger-700" role="alert">{keyError}</p>
		{:else if keyStatus}
			<p class="mt-2 text-sm text-success-600" role="status">{keyStatus}</p>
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
