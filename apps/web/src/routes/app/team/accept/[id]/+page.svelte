<script lang="ts">
	import { enhance } from '$app/forms';
	import { Users } from '@lucide/svelte';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Team invite · KubeLab</title></svelte:head>

<div class="mx-auto max-w-md card p-6 text-center">
	<span class="mx-auto flex size-10 items-center justify-center rounded-full bg-subtle">
		<Users class="size-5 text-faint" aria-hidden="true" />
	</span>
	{#if data.state === 'ok'}
		<h1 class="mt-4 text-lg font-semibold">Join {data.team}</h1>
		<p class="mt-1 text-sm text-muted">
			{data.seat
				? 'The team plan covers you for as long as you are in the team: everything in Pro.'
				: 'The team plan has no free seat right now. You join on your own plan until an admin adds a seat.'}
		</p>
		{#if data.ownPro}
			<p class="mt-2 text-sm text-muted">
				Your own Pro keeps renewing. Cancel it under Settings, Billing so you do not pay twice.
			</p>
		{/if}
		<form
			method="POST"
			class="mt-6"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update();
					busy = false;
				};
			}}
		>
			{#if form?.error}<p class="mb-3 text-sm text-danger-700" role="alert">{form.error}</p>{/if}
			<button class="btn-primary w-full" disabled={busy} aria-busy={busy}>
				{busy ? 'Joining' : 'Accept invite'}
			</button>
		</form>
	{:else if data.state === 'other'}
		<h1 class="mt-4 text-lg font-semibold">This invite is for another email</h1>
		<p class="mt-1 text-sm text-muted">
			It was sent to <span class="font-mono break-all">{data.invited}</span>. Sign out, then sign in
			or sign up with that address and open the link again.
		</p>
		<a class="mt-6 btn-secondary w-full" href="/app">Back to KubeLab</a>
	{:else}
		<h1 class="mt-4 text-lg font-semibold">This invite is no longer valid</h1>
		<p class="mt-1 text-sm text-muted">
			It expired, was withdrawn or was already used. Ask your team admin for a new one.
		</p>
		<a class="mt-6 btn-secondary w-full" href="/app">Back to KubeLab</a>
	{/if}
</div>
