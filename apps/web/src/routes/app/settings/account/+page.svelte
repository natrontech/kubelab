<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.ts';

	let { data, form } = $props();
	let busy = $state('');
	let linkError = $state('');
	let confirm = $state('');
	let delPassword = $state('');
	const connectFailed = $derived(page.url.searchParams.get('connect') === 'failed');

	const names: Record<string, string> = { github: 'GitHub', google: 'Google' };

	const submit = (name: string) => () => {
		busy = name;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: name === 'password' });
			busy = '';
		};
	};

	async function connect(provider: string) {
		busy = provider;
		linkError = '';
		const r = await authClient.linkSocial({
			provider,
			callbackURL: '/app/settings/account',
			errorCallbackURL: '/app/settings/account?connect=failed'
		});
		if (r.error) {
			linkError = `${names[provider] ?? provider} did not open. Try again.`;
			busy = '';
		}
	}
</script>

<svelte:head><title>Account · Settings · KubeLab</title></svelte:head>

<div class="space-y-6">
	<section class="card p-5" aria-labelledby="email-h">
		<h2 id="email-h" class="font-semibold">Email</h2>
		<p class="mt-0.5 text-sm text-muted">We send sign-in links and receipts here.</p>
		<p class="mt-4 font-mono text-sm break-all">{data.email}</p>
		<p class="mt-2 text-sm text-muted">
			To change it, write to <a
				class="text-accent-600 underline underline-offset-2"
				href="mailto:support@kubelab.ch"
			>
				support@kubelab.ch
			</a>.
		</p>
	</section>

	<section class="card" aria-labelledby="pw-h">
		{#if data.hasPassword}
			<form method="POST" action="?/password" use:enhance={submit('password')}>
				<div class="space-y-4 p-5">
					<div>
						<h2 id="pw-h" class="font-semibold">Password</h2>
						<p class="mt-0.5 text-sm text-muted">Changing it signs you out on other devices.</p>
					</div>
					<div>
						<label class="label" for="current">Current password</label>
						<input
							class="field"
							id="current"
							name="current"
							type="password"
							autocomplete="current-password"
							required
						/>
					</div>
					<div>
						<label class="label" for="new">New password</label>
						<input
							class="field"
							id="new"
							name="new"
							type="password"
							autocomplete="new-password"
							minlength="10"
							required
							aria-describedby="new-help"
						/>
						<p id="new-help" class="mt-1.5 text-sm text-muted">At least 10 characters.</p>
					</div>
				</div>
				<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
					{#if form?.password?.error}
						<p class="mr-auto text-sm text-danger-700" role="alert">{form.password.error}</p>
					{:else if form?.password?.saved}
						<p class="mr-auto text-sm text-success-600" role="status">Password changed</p>
					{/if}
					<button
						class="btn-primary btn-sm"
						disabled={busy === 'password'}
						aria-busy={busy === 'password'}
					>
						{busy === 'password' ? 'Saving' : 'Change password'}
					</button>
				</div>
			</form>
		{:else}
			<form method="POST" action="?/setPassword" use:enhance={submit('password')}>
				<div class="p-5">
					<h2 id="pw-h" class="font-semibold">Password</h2>
					<p class="mt-0.5 text-sm text-muted">
						You sign in with an email link or a connected account. To add a password, we email you a
						link to choose one.
					</p>
				</div>
				<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
					{#if form?.password?.error}
						<p class="mr-auto text-sm text-danger-700" role="alert">{form.password.error}</p>
					{:else if form?.password?.saved}
						<p class="mr-auto text-sm text-success-600" role="status">
							We sent a link to {data.email}.
						</p>
					{/if}
					<button
						class="btn-primary btn-sm"
						disabled={busy === 'password' || !!form?.password?.saved}
						aria-busy={busy === 'password'}
					>
						{busy === 'password' ? 'Sending' : 'Email me a link'}
					</button>
				</div>
			</form>
		{/if}
	</section>

	<section class="card p-5" aria-labelledby="social-h">
		<h2 id="social-h" class="font-semibold">Connected accounts</h2>
		<p class="mt-0.5 text-sm text-muted">Sign in with one click through these accounts.</p>
		{#if data.social.length}
			<ul class="mt-4 divide-y divide-line">
				{#each data.social as s (s.id)}
					<li class="flex items-center justify-between gap-3 py-3">
						<span class="text-sm">
							<span class="font-medium">{names[s.id] ?? s.id}</span>
							<span class="ml-2 text-muted">{s.account ? 'Connected' : 'Not connected'}</span>
						</span>
						{#if s.account}
							<form method="POST" action="?/unlink" use:enhance={submit(s.id)}>
								<input type="hidden" name="account" value={s.account} />
								{#if data.signInMethods < 2}
									<span class="mr-3 text-sm text-muted">Your only way to sign in</span>
								{/if}
								<button
									class="btn-secondary btn-sm"
									disabled={busy === s.id || data.signInMethods < 2}
								>
									Disconnect
								</button>
							</form>
						{:else}
							<button
								class="btn-secondary btn-sm"
								disabled={busy === s.id}
								aria-busy={busy === s.id}
								onclick={() => connect(s.id)}
							>
								Connect
							</button>
						{/if}
					</li>
				{/each}
			</ul>
			{#if form?.social?.error || linkError}
				<p class="mt-2 text-sm text-danger-700" role="alert">{form?.social?.error || linkError}</p>
			{:else if connectFailed}
				<p class="mt-2 text-sm text-danger-700" role="alert">
					The account was not connected. Its email must match yours, and accounts with two-factor
					sign-in cannot connect one.
				</p>
			{/if}
		{:else}
			<p class="mt-4 rounded-md bg-subtle px-3 py-2 text-sm text-muted">
				No sign-in providers are available yet. Email links and passwords work.
			</p>
		{/if}
	</section>

	<section class="flex flex-wrap items-center gap-4 card p-5" aria-labelledby="export-h">
		<div class="mr-auto">
			<h2 id="export-h" class="font-semibold">Your data</h2>
			<p class="mt-0.5 text-sm text-muted">
				Download everything we store about you as one JSON file.
			</p>
		</div>
		<a class="btn-secondary btn-sm" href="/app/settings/account/export" download>
			Download my data
		</a>
	</section>

	<section class="rounded-lg border border-danger-200 bg-surface shadow-xs" aria-labelledby="del-h">
		<form method="POST" action="?/delete" use:enhance={submit('delete')}>
			<div class="space-y-4 p-5">
				<div>
					<h2 id="del-h" class="font-semibold text-danger-700">Delete account</h2>
					<p class="mt-0.5 text-sm text-muted">This cannot be undone. We delete:</p>
					<ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-fg-2">
						<li>your profile, sign-in methods and sessions</li>
						<li>your progress, XP, badges and certificates</li>
						<li>your support messages</li>
						<li>teams only you own, with their member lists and invites</li>
						<li>your lab environment (we stop it first)</li>
						<li>your plan: a subscription is cancelled now, without a refund</li>
					</ul>
					<p class="mt-2 text-sm text-muted">
						We keep your invoices for our accounting. The newsletter needs no account: if you
						subscribed, unsubscribe with the link in any issue.
					</p>
				</div>
				<div>
					<label class="label" for="confirm">
						Type <span class="font-mono break-all">{data.email}</span> to confirm
					</label>
					<input
						class="field"
						id="confirm"
						name="confirm"
						autocomplete="off"
						spellcheck="false"
						bind:value={confirm}
						aria-describedby={form?.del?.error ? 'del-error' : undefined}
						aria-invalid={form?.del?.error ? 'true' : undefined}
					/>
				</div>
				{#if !data.hasPassword}
					<p class="text-sm text-muted">
						Without a password, deleting needs a sign-in from the last 10 minutes.
					</p>
				{:else}
					<div>
						<label class="label" for="del-password">Your password</label>
						<input
							class="field"
							id="del-password"
							name="password"
							type="password"
							autocomplete="current-password"
							required
							bind:value={delPassword}
						/>
					</div>
				{/if}
			</div>
			<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
				{#if form?.del?.error}
					<p id="del-error" class="mr-auto text-sm text-danger-700" role="alert">
						{form.del.error}
					</p>
				{/if}
				<button
					class="btn-danger btn-sm"
					disabled={busy === 'delete' ||
						confirm.trim().toLowerCase() !== data.email.toLowerCase() ||
						(data.hasPassword && !delPassword)}
					aria-busy={busy === 'delete'}
				>
					{busy === 'delete' ? 'Deleting' : 'Delete my account'}
				</button>
			</div>
		</form>
	</section>
</div>
