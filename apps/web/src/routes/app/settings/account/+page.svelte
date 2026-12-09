<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.ts';

	let { data, form } = $props();
	let busy = $state('');
	let linkError = $state('');
	let confirm = $state('');
	const connectFailed = $derived(page.url.searchParams.get('connect') === 'failed');
	const otherEmail = $derived(page.url.searchParams.get('error') === 'email_does_not_match');

	const names: Record<string, string> = { github: 'GitHub', google: 'Google' };
	type Change = {
		email: string;
		error?: string;
		sent?: boolean;
		resent?: boolean;
		done?: boolean;
		stale?: boolean;
	};
	const change = $derived(form?.change as Change | undefined);
	// The field that held focus goes away with each step: focus moves to what replaces it.
	const focus = (n: HTMLElement, on = true) => {
		if (on) n.focus();
		return { update: (now: boolean) => void (now && n.focus()) };
	};

	const submit = (name: string) => () => {
		busy = name;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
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
		<h2
			id="email-h"
			class="font-semibold focus:outline-none"
			tabindex="-1"
			use:focus={!!change?.done}
		>
			Email
		</h2>
		<p class="mt-0.5 text-sm text-muted">We send sign-in codes, links and receipts here.</p>
		<p class="mt-4 font-mono text-sm break-all">{data.email}</p>
		{#if change?.done}
			<p class="mt-2 text-sm text-success-600" role="status">
				Changed. We told your old address and signed you out in every other browser.
			</p>
		{/if}

		{#if !data.fresh || change?.stale}
			<!-- A plain form post: the action signs out, and the sign-in page comes back here. -->
			<form
				method="POST"
				action="?/reauth"
				class="mt-4 flex flex-wrap items-center justify-between gap-3"
			>
				<p id="email-reauth-why" class="text-sm text-muted">
					Changing your email needs a sign-in from the last 10 minutes. The button signs you out and
					brings you back here.
				</p>
				<button class="btn-primary" aria-describedby="email-reauth-why" use:focus={!!change?.stale}>
					Sign in again to change it
				</button>
			</form>
		{:else if change?.sent}
			<form method="POST" action="?/changeEmail" class="mt-4" use:enhance={submit('change')}>
				<input type="hidden" name="email" value={change.email} />
				<label class="label" for="email-code">Code sent to {change.email}</label>
				<div class="flex flex-wrap items-end gap-2">
					<input
						class="field w-40 font-mono tracking-widest"
						id="email-code"
						name="code"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxlength="6"
						pattern={'[0-9]{6}'}
						required
						use:focus
						aria-describedby="email-code-hint{change.error ? ' change-error' : ''}"
						aria-invalid={change.error ? 'true' : undefined}
					/>
					<button class="btn-primary" disabled={busy === 'change'}>Change email</button>
				</div>
				<p id="email-code-hint" class="mt-2 text-sm text-muted">
					We sent a code unless another account uses this address. It expires in 5 minutes.
					<button
						class="text-accent-600 underline underline-offset-2"
						formaction="?/emailCode"
						formnovalidate
						name="resend"
						value="1"
						disabled={busy === 'change'}
					>
						Send a new code
					</button>
					or
					<a class="text-accent-600 underline underline-offset-2" href="/app/settings/account">
						use another address
					</a>.
				</p>
				{#if change.resent && !change.error}
					<p class="mt-2 text-sm text-success-600" role="status">We sent a new code.</p>
				{/if}
			</form>
		{:else}
			<form
				method="POST"
				action="?/emailCode"
				class="mt-4 flex flex-wrap items-end gap-2"
				use:enhance={submit('code')}
			>
				<div class="min-w-56 flex-1">
					<label class="label" for="new-email">New email</label>
					<input
						class="field"
						id="new-email"
						name="email"
						type="email"
						autocomplete="email"
						required
						value={change?.done ? '' : (change?.email ?? '')}
						aria-describedby={change?.error ? 'change-error' : undefined}
						aria-invalid={change?.error ? 'true' : undefined}
					/>
				</div>
				<button class="btn-primary" disabled={busy === 'code'}>Send code</button>
			</form>
		{/if}
		{#if change?.error}
			<p id="change-error" class="mt-2 text-sm text-danger-700" role="alert">{change.error}</p>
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
								<button class="btn-secondary btn-sm" disabled={busy === s.id}> Disconnect </button>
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
			{:else if connectFailed && otherEmail}
				<!-- Better Auth takes GitHub's public profile email, else the primary one. A learner
				     whose KubeLab address is only a secondary GitHub email cannot tell that. -->
				<p class="mt-2 text-sm text-danger-700" role="alert">
					The account was not connected: its email is not {data.email}. GitHub sends the public
					email of your profile, or your primary email if none is public.
				</p>
			{:else if connectFailed}
				<p class="mt-2 text-sm text-danger-700" role="alert">
					The account was not connected. Its email must match yours, and admins cannot connect one.
				</p>
			{/if}
		{:else}
			<p class="mt-4 rounded-md bg-subtle px-3 py-2 text-sm text-muted">
				No sign-in providers are available yet. Email codes, links and passkeys work.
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
						<li>your plan: a subscription is canceled now, without a refund</li>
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
				<p class="text-sm text-muted">Deleting needs a sign-in from the last 10 minutes.</p>
			</div>
			<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
				{#if form?.del?.error}
					<p id="del-error" class="mr-auto text-sm text-danger-700" role="alert">
						{form.del.error}
					</p>
				{/if}
				<button
					class="btn-danger btn-sm"
					disabled={busy === 'delete' || confirm.trim().toLowerCase() !== data.email.toLowerCase()}
					aria-busy={busy === 'delete'}
				>
					{busy === 'delete' ? 'Deleting' : 'Delete my account'}
				</button>
			</div>
		</form>
	</section>
</div>
