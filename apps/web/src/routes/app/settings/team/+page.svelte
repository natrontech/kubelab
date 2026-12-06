<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { CircleAlert, Users } from '@lucide/svelte';
	import CheckoutDone from '#lib/components/CheckoutDone.svelte';
	import { money } from '#lib/money.ts';
	import { toStripe } from '../stripe.ts';
	import { ask } from '#lib/confirm.svelte.ts';

	let { data, form } = $props();
	let busy = $state('');
	let error = $state('');
	// svelte-ignore state_referenced_locally
	let seatsText = $state(String(data.minSeats));
	const seats = $derived(Number(seatsText));

	const used = $derived(data.members.length + data.invites.length);
	const full = $derived(!!data.sub && used >= data.sub.seats);
	const checkout = $derived(page.url.searchParams.get('checkout'));

	async function go(
		name: string,
		path: '/api/billing/checkout' | '/api/billing/portal',
		body: object
	) {
		busy = name;
		error = '';
		error = (await toStripe(path, body)) ?? '';
		if (error) busy = '';
	}

	const submit = (name: string) => () => {
		busy = name;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update();
			busy = '';
		};
	};
</script>

<svelte:head><title>Team · Settings · KubeLab</title></svelte:head>
<!-- Back from Stripe, the browser may restore this page as it was: buttons still busy. -->
<svelte:window onpageshow={(e) => e.persisted && (busy = '')} />

<div class="space-y-6">
	{#if checkout === 'done'}<CheckoutDone plan="team" arrived={!!data.sub} />{/if}
	{#if error}
		<p
			class="flex items-start gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
			role="alert"
		>
			<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			{error}
		</p>
	{/if}

	{#if data.membership}
		<section class="card" aria-labelledby="member-h">
			<div class="p-5">
				<h2 id="member-h" class="font-semibold">{data.membership.name}</h2>
				<p class="mt-0.5 text-sm text-muted">
					{data.membership.covered
						? 'You are a member. The team plan gives you everything in Pro.'
						: 'You are a member. The team plan has no seat for you right now: ask a team admin.'}
				</p>
				{#if form?.leave?.error}
					<p class="mt-2 text-sm text-danger-700" role="alert">{form.leave.error}</p>
				{/if}
			</div>
			<form
				method="POST"
				action="?/leave"
				class="flex justify-end border-t border-line px-5 py-3"
				use:enhance={async ({ cancel }) => {
					const yes = await ask({
						title: `Leave ${data.membership?.name}?`,
						body: 'The team plan stops covering you now, and you stop teaching its open workshops. Your progress and certificates stay. To come back, ask for a new invite.',
						ok: 'Leave team',
						danger: true
					});
					return yes ? submit('leave')() : cancel();
				}}
			>
				<button class="btn-secondary btn-sm" disabled={!!busy} aria-busy={busy === 'leave'}>
					{busy === 'leave' ? 'Leaving' : 'Leave team'}
				</button>
			</form>
		</section>
	{:else if form?.leave && !form.leave.error}
		<p class="text-sm text-success-600" role="status">You left the team.</p>
	{/if}

	{#if !data.sub && (data.org || !data.membership)}
		<section class="card" aria-labelledby="start-h">
			<div class="p-5">
				{#if !data.org}
					<span class="flex size-10 items-center justify-center rounded-full bg-subtle">
						<Users class="size-5 text-faint" aria-hidden="true" />
					</span>
				{/if}
				<h2 id="start-h" class="mt-3 font-semibold">
					{data.org ? `${data.org.name} has no plan yet` : 'You do not have a team yet'}
				</h2>
				<p class="mt-0.5 text-sm text-muted">
					A team plan gives every member Pro. You pay per seat, yearly, from {data.minSeats} seats.
					{#if data.price?.yearly}
						{money(data.price.yearly, data.price.currency)} per seat a year, excl. VAT.
					{/if}
				</p>
				<div class="mt-4 max-w-40">
					<label class="label" for="seats">Seats</label>
					<input
						class="field tabular-nums"
						id="seats"
						inputmode="numeric"
						pattern="[0-9]*"
						bind:value={seatsText}
						aria-describedby="seats-help"
					/>
				</div>
				<p id="seats-help" class="mt-1.5 text-sm text-muted">You can add seats later.</p>
			</div>
			<div class="flex justify-end border-t border-line px-5 py-3">
				{#if data.org && data.org.role !== 'owner'}
					<p class="text-sm text-muted">Ask the team owner to start a plan.</p>
				{:else}
					<button
						class="btn-primary btn-sm"
						disabled={!!busy || !(seats >= data.minSeats)}
						aria-busy={busy === 'team'}
						onclick={() => go('team', '/api/billing/checkout', { plan: 'team', seats })}
					>
						{busy === 'team' ? 'Opening checkout' : 'Start team plan'}
					</button>
				{/if}
			</div>
		</section>
	{:else if data.sub}
		<section class="card" aria-labelledby="seats-h">
			<div class="p-5">
				<h2 id="seats-h" class="font-semibold">{data.org?.name}</h2>
				<p class="mt-3 text-sm tabular-nums">
					<span class="font-medium">{used} of {data.sub.seats} seats used</span>
					{#if data.invites.length}<span class="text-muted">
							({data.invites.length}
							{data.invites.length === 1 ? 'invite' : 'invites'} pending)
						</span>{/if}
				</p>
				{#if data.members.length > data.sub.seats}
					<p class="mt-2 flex gap-2 text-sm" role="status">
						<CircleAlert class="mt-0.5 size-4 shrink-0 text-warning-700" aria-hidden="true" />
						The team has {data.members.length} members and {data.sub.seats} seats. The
						{data.sub.seats} who joined first have Pro. Add seats or remove members.
					</p>
				{/if}
				<div
					class="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"
					role="progressbar"
					aria-label="Seats used"
					aria-valuenow={used}
					aria-valuemin={0}
					aria-valuemax={data.sub.seats}
				>
					<div
						class="h-full rounded-full {full ? 'bg-warning-500' : 'bg-accent-500'}"
						style="width: {Math.min(100, Math.round((used / data.sub.seats) * 100))}%"
					></div>
				</div>
			</div>
			<div class="flex justify-end border-t border-line px-5 py-3">
				{#if data.org?.role === 'owner'}
					<button
						class="btn-secondary btn-sm"
						disabled={!!busy}
						aria-busy={busy === 'seats'}
						onclick={() => go('seats', '/api/billing/portal', { seats: true })}
					>
						{busy === 'seats' ? 'Opening Stripe' : 'Change seats'}
					</button>
				{:else}
					<p class="text-sm text-muted">The team owner changes seats.</p>
				{/if}
			</div>
		</section>

		<form method="POST" action="?/invite" class="card" use:enhance={submit('invite')}>
			<div class="p-5">
				<h2 class="font-semibold">Invite a member</h2>
				<p class="mt-0.5 text-sm text-muted">We send them a link. Each member takes one seat.</p>
				<label class="mt-4 label" for="email">Email</label>
				<input
					class="field"
					id="email"
					name="email"
					type="email"
					autocomplete="off"
					required
					value={form?.invite?.email ?? ''}
					aria-invalid={form?.invite?.error ? 'true' : undefined}
					aria-describedby={form?.invite?.error ? 'invite-error' : undefined}
				/>
			</div>
			<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
				{#if form?.invite?.error}
					<p id="invite-error" class="mr-auto text-sm text-danger-700" role="alert">
						{form.invite.error}
					</p>
				{:else if form?.invite?.sent}
					<p class="mr-auto text-sm text-success-600" role="status">
						Invite sent to {form.invite.sent}
					</p>
				{/if}
				<button class="btn-primary btn-sm" disabled={!!busy || full} aria-busy={busy === 'invite'}>
					{busy === 'invite' ? 'Sending' : full ? 'All seats taken' : 'Send invite'}
				</button>
			</div>
		</form>
	{/if}

	{#if data.org}
		<section class="card" aria-labelledby="members-h">
			<div class="p-5 pb-3">
				<h2 id="members-h" class="font-semibold">Members</h2>
				{#if form?.list?.error}
					<p class="mt-2 text-sm text-danger-700" role="alert">{form.list.error}</p>
				{:else if form?.list?.done}
					<p class="mt-2 text-sm text-success-600" role="status">{form.list.done}</p>
				{/if}
			</div>
			<ul class="divide-y divide-line border-t border-line">
				{#each data.members as m (m.id)}
					<li class="flex items-center justify-between gap-3 px-5 py-3">
						<span class="min-w-0 text-sm">
							<span class="block truncate font-medium">
								{m.name}{m.userId === data.me ? ' (you)' : ''}
							</span>
							<span class="block truncate text-muted">{m.email}</span>
						</span>
						<span class="flex shrink-0 items-center gap-3">
							<span
								class="inline-flex h-5 items-center rounded-xs bg-subtle px-2 text-xs font-medium text-fg-2 capitalize"
							>
								{m.role}
							</span>
							{#if m.role !== 'owner' && m.userId !== data.me}
								<form
									method="POST"
									action="?/remove"
									use:enhance={async ({ cancel }) => {
										const yes = await ask({
											title: `Remove ${m.name}?`,
											body: 'Their Pro from your team ends now, and they stop teaching your open workshops. To undo this, invite them again.',
											ok: 'Remove',
											danger: true
										});
										return yes ? submit(`rm-${m.id}`)() : cancel();
									}}
								>
									<input type="hidden" name="id" value={m.id} />
									<button
										class="btn-ghost btn-sm"
										disabled={!!busy}
										aria-busy={busy === `rm-${m.id}`}
										aria-label="Remove {m.name}"
									>
										{busy === `rm-${m.id}` ? 'Removing' : 'Remove'}
									</button>
								</form>
							{/if}
						</span>
					</li>
				{/each}
				{#each data.invites as i (i.id)}
					<li class="flex items-center justify-between gap-3 px-5 py-3">
						<span class="min-w-0 text-sm">
							<span class="block truncate font-medium">{i.email}</span>
							<span class="block text-muted">Invite pending</span>
						</span>
						<form method="POST" action="?/cancel" use:enhance={submit(`inv-${i.id}`)}>
							<input type="hidden" name="id" value={i.id} />
							<button
								class="btn-ghost btn-sm"
								disabled={!!busy}
								aria-label="Withdraw invite for {i.email}"
							>
								Withdraw
							</button>
						</form>
					</li>
				{/each}
			</ul>
			{#if data.members.length === 1 && !data.invites.length}
				<p class="border-t border-line px-5 py-4 text-sm text-muted">
					Only you so far.{data.sub ? ' Invite your first member above.' : ''}
				</p>
			{/if}
		</section>
	{/if}
</div>
