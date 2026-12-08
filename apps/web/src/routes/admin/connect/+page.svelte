<script lang="ts">
	import { ShieldCheck } from '@lucide/svelte';
	import { authClient } from '#lib/auth-client.ts';

	let { data } = $props();
	const act = $derived(data.scopes.filter((s) => s === 'support' || s === 'admin:act'));

	// Signed out, /admin sends the reload to the sign-in page and back here with the same request.
	async function signInAgain() {
		await authClient.signOut();
		location.reload();
	}
</script>

<svelte:head><title>Connect Claude · Admin · KubeLab</title></svelte:head>

<div class="max-w-xl">
	<h1 class="flex items-center gap-2 text-2xl font-semibold">
		<ShieldCheck class="size-6 text-accent-600" aria-hidden="true" /> Connect Claude to KubeLab admin
	</h1>
	<p class="mt-3 text-fg-2">
		An app that calls itself <strong class="font-semibold text-fg">{data.name || 'unnamed'}</strong>
		wants to read admin data as you. It returns to
		<strong class="font-semibold text-fg">{data.to}</strong>. Allow it only if you started
		connecting there just now.
	</p>

	<div class="mt-6 card p-5 text-sm">
		<h2 class="font-semibold">It can read</h2>
		<ul class="mt-2 list-disc space-y-1 pl-5 text-fg-2">
			<li>Accounts: search by email, and one account's plan, lab time and teams</li>
			<li>Organizations, workshops and the support inbox</li>
			<li>Content statistics, the lab fleet and the kill switch state</li>
		</ul>
		<p class="mt-3 text-fg-2">
			With read access only, it cannot change anything. Every call is logged under your name. A
			token lasts 15 minutes and renews itself. After 7 days without use, Claude asks you to sign in
			again. You can revoke it any time under
			<a href="/admin/claude" class="text-accent-600 hover:underline">Claude</a> in the admin menu.
		</p>
		{#if data.scopes.length}
			<p class="mt-3 text-xs text-muted">Scopes asked for: {data.scopes.join(', ')}</p>
		{/if}
	</div>

	{#if act.length}
		<div class="mt-6 card p-5 text-sm" role="group" aria-labelledby="act">
			<h2 id="act" class="font-semibold">It can also act, if you tick it</h2>
			<p class="mt-2 text-fg-2">
				Claude asks you before each action. Text in support mail and account names can try to steer
				Claude, so tick only what you need now.
			</p>
			{#if act.includes('support')}
				<label class="mt-3 flex gap-2">
					<input type="checkbox" name="act" value="support" form="decide" class="mt-1" />
					<span>
						<strong class="font-semibold">Support:</strong>
						<span class="text-fg-2">
							set a support mail's status, save a reply draft (it sends no mail), resend an email
							confirmation, add up to 20 lab hours, stop a learner's lab
						</span>
					</span>
				</label>
			{/if}
			{#if act.includes('admin:act')}
				<label class="mt-3 flex gap-2">
					<input type="checkbox" name="act" value="admin:act" form="decide" class="mt-1" />
					<span>
						<strong class="font-semibold">Fleet:</strong>
						<span class="text-fg-2">
							pause and resume new labs for everyone (the kill switch), set how many VMs stay warm,
							sweep servers no lab owns
						</span>
					</span>
				</label>
			{/if}
		</div>
	{/if}

	{#if !data.fresh}
		<p class="mt-6 text-sm text-fg-2">
			To allow it, sign in again first: your last sign-in was more than 10 minutes ago. You come
			back to this page.
		</p>
	{/if}
	<form id="decide" method="POST" class="mt-6 flex flex-wrap gap-3">
		<input type="hidden" name="query" value={data.query} />
		{#if data.fresh}
			<button class="btn-primary" formaction="?/allow">Allow</button>
		{:else}
			<button type="button" class="btn-primary" onclick={signInAgain}>Sign in again</button>
		{/if}
		<button class="btn-secondary" formaction="?/deny">Deny</button>
	</form>
</div>
